import { DomainError, domainError } from '../../domain/errors/domain-error';
import { PaymentMethod, createPaymentMethod } from '../../domain/models/payment-method.model';
import { err, ok, Result } from '../../domain/result';

/**
 * Maps a raw payment methods collection payload to validated domain payment methods.
 *
 * The payload must be an array; every element goes through
 * {@link createPaymentMethod}. Fail-fast for catalogs: if any element violates the
 * domain contract, none of them is delivered and every violation is returned
 * with its collection index for context.
 *
 * @param raw Raw `data` payload, typically the API response body.
 * @returns Successful result with the payment methods, or every violation found.
 */
export function mapPaymentMethods(raw: unknown): Result<PaymentMethod[], readonly DomainError[]> {
  if (!Array.isArray(raw)) {
    return err([domainError('paymentMethods', 'Payment methods payload must be an array.')]);
  }

  const paymentMethods: PaymentMethod[] = [];
  const errors: DomainError[] = [];

  raw.forEach((item, index) => {
    const mapped = createPaymentMethod(item);

    if (mapped.ok) {
      paymentMethods.push(mapped.value);
      return;
    }

    errors.push(
      ...mapped.error.map((error) => domainError(`paymentMethods[${index}].${error.field}`, error.message))
    );
  });

  if (errors.length > 0) {
    return err(errors);
  }

  return ok(paymentMethods);
}
