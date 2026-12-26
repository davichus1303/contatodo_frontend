import { DomainError, domainError } from '../errors/domain-error';
import { err, ok, Result } from '../result';
import { isFiniteNumber, isNonEmptyString, isRecord, optionalString } from '../validation/primitive.rules';
import { PRODUCT_TRANSFERS_CONSTANTS } from '@shared/constants/product-transfers.constants';

const ERRORS = PRODUCT_TRANSFERS_CONSTANTS.MODEL.ERRORS;

const REQUIRED_ITEM_STRING_FIELDS = [
  'productOid',
  'productName',
  'originBranchOid',
  'originBranchName',
  'destinationBranchOid',
  'destinationBranchName'
] as const;

const OPTIONAL_ITEM_STRING_FIELDS = ['unitOfMeasureOid', 'unitName'] as const;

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
    return err([domainError('productTransferItem', ERRORS.ITEM_PAYLOAD_MUST_BE_OBJECT)]);
  }

  const errors: DomainError[] = [];
  collectItemErrors(raw, errors);

  if (errors.length > 0) {
    return err(errors);
  }

  return ok(buildItem(raw));
}

/**
 * Accumulates every item rule violation in payload order.
 *
 * @param raw Validated record payload of one transfer line.
 * @param errors Collector that receives each violation found.
 */
function collectItemErrors(raw: Record<string, unknown>, errors: DomainError[]): void {
  for (const field of REQUIRED_ITEM_STRING_FIELDS) {
    if (!isNonEmptyString(raw[field])) {
      errors.push(domainError(field, ERRORS.ITEM_FIELD_MUST_BE_NON_EMPTY_STRING(field)));
    }
  }

  const quantity = raw['quantity'];
  if (!isFiniteNumber(quantity) || !Number.isInteger(quantity) || quantity <= 0) {
    errors.push(domainError('quantity', ERRORS.ITEM_QUANTITY_MUST_BE_POSITIVE_INTEGER));
  }

  for (const field of OPTIONAL_ITEM_STRING_FIELDS) {
    const value = raw[field];
    if (value !== undefined && value !== null && typeof value !== 'string') {
      errors.push(domainError(field, ERRORS.ITEM_FIELD_MUST_BE_STRING_WHEN_PRESENT(field)));
    }
  }
}

/**
 * Projects a validated record payload into a {@link ProductTransferItem}.
 *
 * @param raw Record payload that already passed {@link collectItemErrors}.
 * @returns Transfer line with trimmed required fields and optional snapshots.
 */
function buildItem(raw: Record<string, unknown>): ProductTransferItem {
  return {
    productOid: (raw['productOid'] as string).trim(),
    productName: (raw['productName'] as string).trim(),
    quantity: raw['quantity'] as number,
    unitOfMeasureOid: optionalString(raw['unitOfMeasureOid']),
    unitName: optionalString(raw['unitName']),
    originBranchOid: (raw['originBranchOid'] as string).trim(),
    originBranchName: (raw['originBranchName'] as string).trim(),
    destinationBranchOid: (raw['destinationBranchOid'] as string).trim(),
    destinationBranchName: (raw['destinationBranchName'] as string).trim()
  };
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
    return err([domainError('productTransfer', ERRORS.PAYLOAD_MUST_BE_OBJECT)]);
  }

  const errors: DomainError[] = [];
  if (!isNonEmptyString(raw['id'])) {
    errors.push(domainError('id', ERRORS.ID_MUST_BE_NON_EMPTY_STRING));
  }

  for (const field of ['byUserOid', 'companyOid', 'createdDate', 'updatedDate'] as const) {
    const value = raw[field];
    if (value !== undefined && value !== null && typeof value !== 'string') {
      errors.push(domainError(field, ERRORS.FIELD_MUST_BE_STRING_WHEN_PRESENT(field)));
    }
  }

  const isDeleted = raw['isDeleted'];
  if (isDeleted !== undefined && isDeleted !== null && typeof isDeleted !== 'boolean') {
    errors.push(domainError('isDeleted', ERRORS.IS_DELETED_MUST_BE_BOOLEAN));
  }

  const products: ProductTransferItem[] = [];
  if (!Array.isArray(raw['products'])) {
    errors.push(domainError('products', ERRORS.PRODUCTS_MUST_BE_ARRAY));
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
