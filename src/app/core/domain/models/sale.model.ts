import { DomainError, domainError } from '../errors/domain-error';
import { Deal, createDeal } from './deal.model';
import { err, ok, Result } from '../result';
import { isFiniteNumber, isNonEmptyString, isRecord, optionalString } from '../validation/primitive.rules';
import { SALES_CONSTANTS } from '@shared/constants/sales.constants';

/**
 * Product line belonging to a sale.
 */
export interface SaleProduct {
  readonly productOid: string;
  readonly productName?: string;
  readonly quantity: number;
  readonly unitOfMeasureOid?: string;
  readonly unitOfMeasureName?: string;
  readonly unitOfMeasureAbbrev?: string;
  readonly partialPrice: number;
  readonly promotions: readonly Deal[];
}

/**
 * Payment method line assigned to a sale.
 */
export interface SalePaymentMethod {
  readonly oid: string;
  readonly name: string;
  readonly amount: number;
}

/**
 * Sale entity of the sales domain.
 */
export interface Sale {
  readonly id: string;
  readonly saleNumber: number;
  readonly products: readonly SaleProduct[];
  readonly userOid: string;
  readonly totalCost: number;
  readonly originalTotalPrice: number;
  readonly totalSalePrice: number;
  readonly saleDate: string;
  readonly notes: string;
  readonly createdDate: string;
  readonly updatedDate: string;
  readonly paymentMethods?: readonly SalePaymentMethod[];
  readonly branchOid?: string;
}

/**
 * Aggregated metrics of the sales history summary.
 *
 * <p>Every value is computed by the backend for the same company and date
 * range used to load the history.</p>
 */
export interface SaleHistorySummary {
  readonly totalSales: number;
  readonly totalRevenue: number;
  readonly totalCost: number;
  readonly grossProfit: number;
  readonly totalExpenses: number;
  readonly netProfit: number;
}

/**
 * Builds a validated {@link SaleHistorySummary} from raw transport data.
 *
 * @param raw Raw payload, typically the API response body.
 * @returns Successful result with the summary, or every violation found.
 */
export function createSaleHistorySummary(raw: unknown): Result<SaleHistorySummary, readonly DomainError[]> {
  if (!isRecord(raw)) {
    return err([domainError('saleHistorySummary', 'Sale history summary payload must be an object.')]);
  }

  const fields = [
    'totalSales',
    'totalRevenue',
    'totalCost',
    'grossProfit',
    'totalExpenses',
    'netProfit'
  ] as const;

  const errors: DomainError[] = [];
  for (const field of fields) {
    if (!isFiniteNumber(raw[field])) {
      errors.push(domainError(field, `Sale history summary ${field} must be a finite number.`));
    }
  }

  if (errors.length > 0) {
    return err(errors);
  }

  return ok({
    totalSales: raw['totalSales'] as number,
    totalRevenue: raw['totalRevenue'] as number,
    totalCost: raw['totalCost'] as number,
    grossProfit: raw['grossProfit'] as number,
    totalExpenses: raw['totalExpenses'] as number,
    netProfit: raw['netProfit'] as number
  });
}

/**
 * Builds a validated {@link Sale} from raw transport data.
 *
 * Load-bearing invariants are enforced: the payload must be an object, the
 * identity/date fields must be non-empty strings, every monetary/quantity
 * field must be a finite number and the sale must carry at least one product
 * line. The owning user comes from the backend's `byUserOid` field, falling
 * back to `userOid` for tolerance. The optional text fields collapse to
 * `undefined` when absent and `notes` defaults to an empty string so partial
 * payloads never leak invalid values. Line units of measure are optional
 * because legacy sales were registered without one.
 *
 * @param raw Raw payload, typically an API list item.
 * @returns Successful result with the sale, or every violation found.
 */
export function createSale(raw: unknown): Result<Sale, readonly DomainError[]> {
  if (!isRecord(raw)) {
    return err([domainError('sale', 'Sale payload must be an object.')]);
  }

  const errors: DomainError[] = [];

  const rawUserOid =
    raw[SALES_CONSTANTS.MODEL.FIELDS.BY_USER_OID] ?? raw[SALES_CONSTANTS.MODEL.FIELDS.USER_OID];

  for (const field of ['id', 'saleDate', 'createdDate', 'updatedDate'] as const) {
    if (!isNonEmptyString(raw[field])) {
      errors.push(domainError(field, `Sale ${field} must be a non-empty string.`));
    }
  }

  if (!isNonEmptyString(rawUserOid)) {
    errors.push(
      domainError(SALES_CONSTANTS.MODEL.FIELDS.USER_OID, SALES_CONSTANTS.MODEL.ERRORS.USER_OID_MUST_BE_NON_EMPTY_STRING)
    );
  }

  const numericFields = [
    'saleNumber',
    'totalCost',
    'originalTotalPrice',
    'totalSalePrice'
  ] as const;
  for (const field of numericFields) {
    if (!isFiniteNumber(raw[field])) {
      errors.push(domainError(field, `Sale ${field} must be a finite number.`));
    }
  }

  const products = normalizeProducts(raw['products'], errors);
  const paymentMethods = normalizePaymentMethods(raw['paymentMethods'], errors);
  const branchOid = optionalString(raw['branchOid']);

  if (errors.length > 0) {
    return err(errors);
  }

  return ok({
    id: (raw['id'] as string).trim(),
    saleNumber: raw['saleNumber'] as number,
    products,
    userOid: (rawUserOid as string).trim(),
    totalCost: raw['totalCost'] as number,
    originalTotalPrice: raw['originalTotalPrice'] as number,
    totalSalePrice: raw['totalSalePrice'] as number,
    saleDate: (raw['saleDate'] as string).trim(),
    notes: optionalString(raw['notes']) ?? '',
    createdDate: (raw['createdDate'] as string).trim(),
    updatedDate: (raw['updatedDate'] as string).trim(),
    ...(paymentMethods !== undefined ? { paymentMethods } : {}),
    ...(branchOid !== undefined ? { branchOid } : {})
  });
}

/**
 * Normalizes and validates the product lines of a sale.
 *
 * @param raw Raw `products` value.
 * @param errors Collection where validation violations are recorded.
 * @returns Validated product lines.
 */
function normalizeProducts(raw: unknown, errors: DomainError[]): readonly SaleProduct[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    errors.push(domainError('products', 'Sale products must be a non-empty array.'));
    return [];
  }

  const products: SaleProduct[] = [];

  raw.forEach((item, index) => {
    if (!isRecord(item)) {
      errors.push(domainError('products', `Sale products[${index}] must be an object.`));
      return;
    }

    if (!isNonEmptyString(item['productOid'])) {
      errors.push(domainError('productOid', `Sale products[${index}].productOid must be a non-empty string.`));
    }
    if (!isFiniteNumber(item['quantity'])) {
      errors.push(domainError('quantity', `Sale products[${index}].quantity must be a finite number.`));
    }
    if (!isFiniteNumber(item['partialPrice'])) {
      errors.push(domainError('partialPrice', `Sale products[${index}].partialPrice must be a finite number.`));
    }

    if (
      !isNonEmptyString(item['productOid']) ||
      !isFiniteNumber(item['quantity']) ||
      !isFiniteNumber(item['partialPrice'])
    ) {
      return;
    }

    products.push({
      productOid: (item['productOid'] as string).trim(),
      productName: optionalString(item['productName']),
      quantity: item['quantity'] as number,
      unitOfMeasureOid: optionalString(item['unitOfMeasureOid']),
      unitOfMeasureName: optionalString(item['unitOfMeasureName']),
      unitOfMeasureAbbrev: optionalString(item['unitOfMeasureAbbrev']),
      partialPrice: item['partialPrice'] as number,
      promotions: normalizePromotions(item['promotions'])
    });
  });

  return products;
}

/**
 * Normalizes the optional promotions of a product line.
 *
 * <p>Entries that do not satisfy the deal contract are dropped instead of
 * failing the whole sale, because promotions are display data joined by the
 * backend.</p>
 *
 * @param raw Raw `promotions` value.
 * @returns Validated promotions, empty when absent or invalid.
 */
function normalizePromotions(raw: unknown): readonly Deal[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.flatMap((item) => {
    const result = createDeal(item);
    return result.ok ? [result.value] : [];
  });
}

/**
 * Normalizes and validates the optional payment method lines of a sale.
 *
 * <p>When the field is absent ({@code undefined} or {@code null}), it is
 * omitted. When present, the value must be an array (possibly empty) and each
 * entry must be an object with non-empty {@code oid}/{@code name} strings and a
 * finite {@code amount} greater than or equal to zero. Invalid entries are
 * reported as domain errors and are not included in the result.</p>
 *
 * @param raw Raw `paymentMethods` value.
 * @param errors Collection where validation violations are recorded.
 * @returns Validated payment method lines, or {@code undefined} when absent.
 */
function normalizePaymentMethods(
  raw: unknown,
  errors: DomainError[]
): readonly SalePaymentMethod[] | undefined {
  if (raw === undefined || raw === null) {
    return undefined;
  }

  if (!Array.isArray(raw)) {
    errors.push(domainError('paymentMethods', 'Sale paymentMethods must be an array.'));
    return undefined;
  }

  const paymentMethods: SalePaymentMethod[] = [];

  raw.forEach((item, index) => {
    if (!isRecord(item)) {
      errors.push(domainError('paymentMethods', `Sale paymentMethods[${index}] must be an object.`));
      return;
    }

    const oidValid = isNonEmptyString(item['oid']);
    const nameValid = isNonEmptyString(item['name']);
    const amountValue = item['amount'];
    const amountValid = isFiniteNumber(amountValue) && amountValue >= 0;

    if (!oidValid) {
      errors.push(domainError('paymentMethods', `Sale paymentMethods[${index}].oid must be a non-empty string.`));
    }
    if (!nameValid) {
      errors.push(domainError('paymentMethods', `Sale paymentMethods[${index}].name must be a non-empty string.`));
    }
    if (!amountValid) {
      errors.push(
        domainError(
          'paymentMethods',
          `Sale paymentMethods[${index}].amount must be a finite number greater than or equal to 0.`
        )
      );
    }

    if (!oidValid || !nameValid || !amountValid) {
      return;
    }

    paymentMethods.push({
      oid: (item['oid'] as string).trim(),
      name: (item['name'] as string).trim(),
      amount: amountValue as number
    });
  });

  return paymentMethods;
}
