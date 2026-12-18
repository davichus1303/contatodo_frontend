import { DomainError, domainError } from '../errors/domain-error';
import { err, ok, Result } from '../result';
import { isFiniteNumber, isNonEmptyString, isRecord, optionalString } from '../validation/primitive.rules';

/**
 * Product line of a transfer between two branches of the same company.
 */
export interface ProductTransferItem {
  readonly productOid: string;
  readonly productName: string;
  readonly quantity: number;
  readonly unitOfMeasureOid?: string;
  readonly unitName?: string;
  readonly originBranchOid: string;
  readonly originBranchName: string;
  readonly destinationBranchOid: string;
  readonly destinationBranchName: string;
}

/**
 * Product transfer entity returned by the backend.
 */
export interface ProductTransfer {
  readonly id: string;
  readonly products: readonly ProductTransferItem[];
  readonly byUserOid?: string;
  readonly companyOid?: string;
  readonly createdDate?: string;
  readonly updatedDate?: string;
  readonly isDeleted: boolean;
}

/**
 * Builds a validated {@link ProductTransferItem} from raw transport data.
 *
 * Every rule violation is accumulated before failing. Product and branch
 * identifiers, product and branch names and a positive integer quantity are
 * load-bearing; unit and audit text fields are optional snapshots.
 *
 * @param raw Raw payload, typically an API list item.
 * @returns Successful result with the item, or every violation found.
 */
export function createProductTransferItem(raw: unknown): Result<ProductTransferItem, readonly DomainError[]> {
  if (!isRecord(raw)) {
    return err([domainError('productTransferItem', 'Product transfer item payload must be an object.')]);
  }

  const errors: DomainError[] = [];
  for (const field of [
    'productOid',
    'productName',
    'originBranchOid',
    'originBranchName',
    'destinationBranchOid',
    'destinationBranchName'
  ] as const) {
    if (!isNonEmptyString(raw[field])) {
      errors.push(domainError(field, `Product transfer item ${field} must be a non-empty string.`));
    }
  }

  const quantity = raw['quantity'];
  if (!isFiniteNumber(quantity) || !Number.isInteger(quantity) || quantity <= 0) {
    errors.push(domainError('quantity', 'Product transfer item quantity must be a positive integer.'));
  }

  for (const field of ['unitOfMeasureOid', 'unitName'] as const) {
    const value = raw[field];
    if (value !== undefined && value !== null && typeof value !== 'string') {
      errors.push(domainError(field, `Product transfer item ${field} must be a string when present.`));
    }
  }

  if (errors.length > 0) {
    return err(errors);
  }

  return ok({
    productOid: (raw['productOid'] as string).trim(),
    productName: (raw['productName'] as string).trim(),
    quantity: quantity as number,
    unitOfMeasureOid: optionalString(raw['unitOfMeasureOid']),
    unitName: optionalString(raw['unitName']),
    originBranchOid: (raw['originBranchOid'] as string).trim(),
    originBranchName: (raw['originBranchName'] as string).trim(),
    destinationBranchOid: (raw['destinationBranchOid'] as string).trim(),
    destinationBranchName: (raw['destinationBranchName'] as string).trim()
  });
}

/**
 * Builds a validated {@link ProductTransfer} from raw transport data.
 *
 * Every rule violation is accumulated before failing. The identifier and the
 * product line array are required; audit fields are optional text snapshots and
 * the deletion flag defaults to false when absent.
 *
 * @param raw Raw payload, typically the API response body.
 * @returns Successful result with the transfer, or every violation found.
 */
export function createProductTransfer(raw: unknown): Result<ProductTransfer, readonly DomainError[]> {
  if (!isRecord(raw)) {
    return err([domainError('productTransfer', 'Product transfer payload must be an object.')]);
  }

  const errors: DomainError[] = [];
  if (!isNonEmptyString(raw['id'])) {
    errors.push(domainError('id', 'Product transfer id must be a non-empty string.'));
  }

  for (const field of ['byUserOid', 'companyOid', 'createdDate', 'updatedDate'] as const) {
    const value = raw[field];
    if (value !== undefined && value !== null && typeof value !== 'string') {
      errors.push(domainError(field, `Product transfer ${field} must be a string when present.`));
    }
  }

  const isDeleted = raw['isDeleted'];
  if (isDeleted !== undefined && isDeleted !== null && typeof isDeleted !== 'boolean') {
    errors.push(domainError('isDeleted', 'Product transfer isDeleted must be a boolean when present.'));
  }

  const products: ProductTransferItem[] = [];
  if (!Array.isArray(raw['products'])) {
    errors.push(domainError('products', 'Product transfer products must be an array.'));
  } else {
    raw['products'].forEach((item, index) => {
      const mapped = createProductTransferItem(item);
      if (mapped.ok) {
        products.push(mapped.value);
        return;
      }
      errors.push(
        ...mapped.error.map((error) => domainError(`products[${index}].${error.field}`, error.message))
      );
    });
  }

  if (errors.length > 0) {
    return err(errors);
  }

  return ok({
    id: (raw['id'] as string).trim(),
    products,
    byUserOid: optionalString(raw['byUserOid']),
    companyOid: optionalString(raw['companyOid']),
    createdDate: optionalString(raw['createdDate']),
    updatedDate: optionalString(raw['updatedDate']),
    isDeleted: isDeleted === true
  });
}
