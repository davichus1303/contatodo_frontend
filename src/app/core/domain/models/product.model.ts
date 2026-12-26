import { DomainError, domainError } from '../errors/domain-error';
import { err, ok, Result } from '../result';
import {
  isBoolean,
  isFiniteNumber,
  isNonEmptyString,
  isRecord,
  optionalNumber,
  optionalString
} from '../validation/primitive.rules';

/**
 * Maximum accepted length for a product name (mirrors backend constraint).
 */
export const PRODUCT_NAME_MAX_LENGTH = 100;

/**
 * Maximum accepted length for a product description (mirrors backend constraint).
 */
export const PRODUCT_DESCRIPTION_MAX_LENGTH = 500;

/**
 * Maximum accepted length for a product barcode (mirrors backend constraint).
 */
export const PRODUCT_BARCODE_MAX_LENGTH = 64;

/**
 * Resolved unit of measure attached to a product.
 *
 * <p>Only the available-products endpoint includes this detail, and it is
 * built as an inner join against the active units of the company. The optional
 * `isPack` flag marks the units that represent a pack.</p>
 */
export interface ProductUnitOfMeasureDetail {
  readonly oid: string;
  readonly name: string;
  readonly isPack?: boolean;
}

/**
 * Quantity of a product assigned to a branch.
 *
 * <p>The branch name is resolved by the backend from the branch catalog, so it
 * is authoritative and never sent back on writes.</p>
 */
export interface ProductBranch {
  readonly branchOid: string;
  readonly branchName: string;
  readonly quantity: number;
}

/**
 * Product entity of the catalog domain.
 */
export interface Product {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly unitOfMeasures: readonly string[];
  readonly unitOfMeasureDetails?: readonly ProductUnitOfMeasureDetail[];
  readonly packSize?: number;
  readonly stock: number;
  readonly code: string;
  readonly barcode?: string;
  readonly realCost: number;
  readonly unitRealCost: number;
  readonly unitPublicCost: number;
  readonly urlPhoto?: string;
  readonly isActive: boolean;
  readonly branches?: readonly ProductBranch[];
}

/**
 * Builds a validated {@link Product} from raw transport data.
 *
 * Load-bearing invariants are enforced: the payload must be an object, `id`
 * and `name` must be non-empty strings and the monetary/stock fields must be
 * finite numbers. Text fields are normalized (trimmed) and the status flag is
 * coerced to a boolean; the optional `urlPhoto` collapses to `undefined` when
 * absent and the optional `packSize` must be a positive integer when present.
 *
 * @param raw Raw payload, typically an API list item.
 * @returns Successful result with the product, or every violation found.
 */
export function createProduct(raw: unknown): Result<Product, readonly DomainError[]> {
  if (!isRecord(raw)) {
    return err([domainError('product', 'Product payload must be an object.')]);
  }

  const errors: DomainError[] = [];

  if (!isNonEmptyString(raw['id'])) {
    errors.push(domainError('id', 'Product id must be a non-empty string.'));
  }
  if (!isNonEmptyString(raw['name'])) {
    errors.push(domainError('name', 'Product name must be a non-empty string.'));
  }

  const numericFields = ['stock', 'realCost', 'unitRealCost', 'unitPublicCost'] as const;
  for (const field of numericFields) {
    const v = (raw as any)[field];
    const isRequired = field === 'stock';
    const isMissing = v === null || v === undefined;
    if ((isRequired && isMissing) || (!isMissing && !isFiniteNumber(v))) {
      errors.push(domainError(field, `Product ${field} must be a finite number.`));
    }
  }

  for (const field of ['description', 'code', 'barcode'] as const) {
    const value = raw[field];
    if (value !== undefined && value !== null && typeof value !== 'string') {
      errors.push(domainError(field, `Product ${field} must be a string when present.`));
    }
  }
  const urlPhotoValue = raw['urlPhoto'];
  if (urlPhotoValue !== undefined && urlPhotoValue !== null && typeof urlPhotoValue !== 'string') {
    errors.push(domainError('urlPhoto', 'Product urlPhoto must be a string when present.'));
  }
  const packSize = raw['packSize'];
  if (
    packSize !== undefined &&
    packSize !== null &&
    (!isFiniteNumber(packSize) || !Number.isInteger(packSize) || packSize <= 0)
  ) {
    errors.push(domainError('packSize', 'Product packSize must be a positive integer when present.'));
  }
  const isActive = raw['isActive'];
  if (isActive !== undefined && isActive !== null && !isBoolean(isActive)) {
    errors.push(domainError('isActive', 'Product isActive must be a boolean when present.'));
  }

  const unitOfMeasures = normalizeUnitOfMeasures(raw['unitOfMeasures'], errors);
  const unitOfMeasureDetails = normalizeUnitOfMeasureDetails(raw['unitOfMeasureDetails'], errors);
  const branches = normalizeBranches(raw['branches'], errors);

  if (errors.length > 0) {
    return err(errors);
  }

  return ok({
    id: (raw['id'] as string).trim(),
    name: (raw['name'] as string).trim(),
    description: optionalString(raw['description']) ?? '',
    unitOfMeasures,
    unitOfMeasureDetails,
    packSize: optionalNumber(raw['packSize']),
    stock: raw['stock'] as number,
    code: optionalString(raw['code']) ?? '',
    barcode: optionalString(raw['barcode']),
    realCost: (raw['realCost'] === null || raw['realCost'] === undefined ? 0 : raw['realCost']) as number,
    unitRealCost: (raw['unitRealCost'] === null || raw['unitRealCost'] === undefined ? 0 : raw['unitRealCost']) as number,
    unitPublicCost: (raw['unitPublicCost'] === null || raw['unitPublicCost'] === undefined ? 0 : raw['unitPublicCost']) as number,
    urlPhoto: optionalString(raw['urlPhoto']),
    isActive: raw['isActive'] === true,
    branches
  });
}

/**
 * Normalizes the product unit identifiers.
 *
 * <p>The field is optional for backward compatibility with historical
 * documents, but when present it must be an array of strings. Entries are
 * trimmed and collapsed to unique, non-empty identifiers.</p>
 *
 * @param raw Raw `unitOfMeasures` value.
 * @param errors Collection where validation violations are recorded.
 * @returns Normalized unit identifiers.
 */
function normalizeUnitOfMeasures(raw: unknown, errors: DomainError[]): readonly string[] {
  if (raw === undefined || raw === null) {
    return [];
  }

  if (!Array.isArray(raw)) {
    errors.push(domainError('unitOfMeasures', 'Product unitOfMeasures must be an array when present.'));
    return [];
  }

  const units: string[] = [];

  for (const value of raw) {
    if (typeof value !== 'string') {
      errors.push(domainError('unitOfMeasures', 'Product unitOfMeasures must contain strings.'));
      continue;
    }

    const trimmed = value.trim();
    if (trimmed.length > 0 && !units.includes(trimmed)) {
      units.push(trimmed);
    }
  }

  return units;
}

/**
 * Normalizes the resolved unit details of a product.
 *
 * <p>Each detail carries the identifier and name, plus the pack flag when the
 * backend provides it.</p>
 *
 * @param raw Raw `unitOfMeasureDetails` value.
 * @param errors Collection where validation violations are recorded.
 * @returns Resolved details, or undefined when the field is absent.
 */
function normalizeUnitOfMeasureDetails(
  raw: unknown,
  errors: DomainError[]
): readonly ProductUnitOfMeasureDetail[] | undefined {
  if (raw === undefined || raw === null) {
    return undefined;
  }

  if (!Array.isArray(raw)) {
    errors.push(
      domainError('unitOfMeasureDetails', 'Product unitOfMeasureDetails must be an array when present.')
    );
    return undefined;
  }

  const details: ProductUnitOfMeasureDetail[] = [];

  for (const value of raw) {
    if (!isRecord(value) || !isNonEmptyString(value['oid']) || !isNonEmptyString(value['name'])) {
      errors.push(
        domainError(
          'unitOfMeasureDetails',
          'Product unitOfMeasureDetails must contain oid and name strings.'
        )
      );
      continue;
    }

    const isPack = value['isPack'];
    if (isPack !== undefined && isPack !== null && !isBoolean(isPack)) {
      errors.push(
        domainError(
          'unitOfMeasureDetails',
          'Product unitOfMeasureDetails isPack must be a boolean when present.'
        )
      );
      continue;
    }

    const oid = (value['oid'] as string).trim();
    const name = (value['name'] as string).trim();

    details.push(
      isPack === undefined || isPack === null
        ? { oid, name }
        : { oid, name, isPack }
    );
  }

  return details;
}

/**
 * Normalizes the branch stock assignments of a product.
 *
 * <p>Each assignment carries the branch identifier, the name resolved by the
 * backend and a non-negative integer quantity. The field is optional for
 * backward compatibility with products created before branch assignments
 * existed.</p>
 *
 * @param raw Raw `branches` value.
 * @param errors Collection where validation violations are recorded.
 * @returns Resolved assignments, or undefined when the field is absent.
 */
function normalizeBranches(
  raw: unknown,
  errors: DomainError[]
): readonly ProductBranch[] | undefined {
  if (raw === undefined || raw === null) {
    return undefined;
  }

  if (!Array.isArray(raw)) {
    errors.push(domainError('branches', 'Product branches must be an array when present.'));
    return undefined;
  }

  const branches: ProductBranch[] = [];

  for (const value of raw) {
    if (!isRecord(value) || !isNonEmptyString(value['branchOid'])) {
      errors.push(
        domainError('branches', 'Product branches must contain oid and quantity values.')
      );
      continue;
    }

    const quantity = value['quantity'];
    if (!isFiniteNumber(quantity) || !Number.isInteger(quantity) || quantity < 0) {
      errors.push(
        domainError('branches', 'Product branch quantity must be a non-negative integer.')
      );
      continue;
    }

    const branchName = value['branchName'];
    if (branchName !== undefined && branchName !== null && typeof branchName !== 'string') {
      errors.push(
        domainError('branches', 'Product branch name must be a string when present.')
      );
      continue;
    }

    branches.push({
      branchOid: (value['branchOid'] as string).trim(),
      branchName: optionalString(branchName) ?? '',
      quantity
    });
  }

  return branches;
}
