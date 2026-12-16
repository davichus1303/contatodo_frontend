import { DomainError, domainError } from '../errors/domain-error';
import { err, ok, Result } from '../result';
import { isBoolean, isNonEmptyString, isRecord, optionalString } from '../validation/primitive.rules';

/**
 * Payment method entity as returned by the payment method catalog endpoint.
 */
export interface PaymentMethod {
  readonly id: string;
  readonly name: string;
  readonly description?: string;
  readonly companyOid?: string;
  readonly createdDate?: string;
  readonly updatedDate?: string;
  readonly byUserOid?: string;
  readonly isDelete: boolean;
  readonly isActive: boolean;
  readonly isDefault: boolean;
}

/**
 * Builds a validated {@link PaymentMethod} from raw transport data.
 *
 * The payload must be an object and `id`/`name` must be non-empty strings.
 * Optional textual fields must be strings when present and are normalized to
 * `undefined` when absent or blank. Status flags are coerced to booleans,
 * defaulting to `false`.
 *
 * @param raw Raw payload, typically an API list item.
 * @returns Successful result with the payment method, or every violation found.
 */
export function createPaymentMethod(raw: unknown): Result<PaymentMethod, readonly DomainError[]> {
  if (!isRecord(raw)) {
    return err([domainError('paymentMethod', 'Payment method payload must be an object.')]);
  }

  const errors: DomainError[] = [];

  if (!isNonEmptyString(raw['id'])) {
    errors.push(domainError('id', 'Payment method id must be a non-empty string.'));
  }
  if (!isNonEmptyString(raw['name'])) {
    errors.push(domainError('name', 'Payment method name must be a non-empty string.'));
  }
  for (const field of [
    'description',
    'companyOid',
    'createdDate',
    'updatedDate',
    'byUserOid'
  ] as const) {
    const value = raw[field];
    if (value !== undefined && value !== null && typeof value !== 'string') {
      errors.push(domainError(field, `Payment method ${field} must be a string when present.`));
    }
  }
  for (const field of ['isDelete', 'isActive', 'isDefault'] as const) {
    const value = raw[field];
    if (value !== undefined && value !== null && !isBoolean(value)) {
      errors.push(domainError(field, `Payment method ${field} must be a boolean when present.`));
    }
  }

  if (errors.length > 0) {
    return err(errors);
  }

  return ok({
    id: (raw['id'] as string).trim(),
    name: (raw['name'] as string).trim(),
    description: optionalString(raw['description']),
    companyOid: optionalString(raw['companyOid']),
    createdDate: optionalString(raw['createdDate']),
    updatedDate: optionalString(raw['updatedDate']),
    byUserOid: optionalString(raw['byUserOid']),
    isDelete: raw['isDelete'] === true,
    isActive: raw['isActive'] === true,
    isDefault: raw['isDefault'] === true
  });
}
