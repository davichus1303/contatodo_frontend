import { DomainError, domainError } from '../../domain/errors/domain-error';
import { Sale, createSale } from '../../domain/models/sale.model';
import { err, ok, Result } from '../../domain/result';
import { isRecord } from '../../domain/validation/primitive.rules';
import { SalePage } from '../dto/sale-page.dto';

/**
 * Maps a raw sales collection payload to validated domain sales.
 *
 * The payload must be an array; every element goes through
 * {@link createSale}. Fail-fast: if any element violates the domain contract,
 * none of them is delivered and every violation is returned with its
 * collection index for context.
 *
 * @param raw Raw `data` payload, typically the API response body.
 * @returns Successful result with the sales, or every violation found.
 */
export function mapSales(raw: unknown): Result<Sale[], readonly DomainError[]> {
  if (!Array.isArray(raw)) {
    return err([domainError('sales', 'Sales payload must be an array.')]);
  }

  const sales: Sale[] = [];
  const errors: DomainError[] = [];

  raw.forEach((item, index) => {
    const mapped = createSale(item);

    if (mapped.ok) {
      sales.push(mapped.value);
      return;
    }

    errors.push(...mapped.error.map((error) => domainError(`sales[${index}].${error.field}`, error.message)));
  });

  if (errors.length > 0) {
    return err(errors);
  }

  return ok(sales);
}

/**
 * Maps a raw cursor-paginated sales payload to a validated {@link SalePage}.
 *
 * The payload must be an object whose {@code content} is a valid sales array,
 * whose {@code size} is a finite number, whose {@code hasNext} and
 * {@code hasPrevious} flags are booleans and whose cursors are strings or
 * null. Every violation is accumulated before failing.
 *
 * @param raw Raw `data` payload of the paged endpoint.
 * @returns Successful result with the page, or every violation found.
 */
export function mapSalePage(raw: unknown): Result<SalePage, readonly DomainError[]> {
  if (!isRecord(raw)) {
    return err([domainError('page', 'Sale page payload must be an object.')]);
  }

  const errors: DomainError[] = [];
  const content = mapSales(raw['content']);

  if (!content.ok) {
    errors.push(...content.error);
  }

  const size = raw['size'];
  if (typeof size !== 'number' || !Number.isFinite(size)) {
    errors.push(domainError('size', 'Sale page size must be a finite number.'));
  }

  const flags: Record<'hasNext' | 'hasPrevious', boolean> = { hasNext: false, hasPrevious: false };
  for (const field of ['hasNext', 'hasPrevious'] as const) {
    const value = raw[field];
    if (typeof value !== 'boolean') {
      errors.push(domainError(field, `Sale page ${field} must be a boolean.`));
    } else {
      flags[field] = value;
    }
  }

  const cursors: Record<'nextCursor' | 'previousCursor', string | null> = {
    nextCursor: null,
    previousCursor: null
  };
  for (const field of ['nextCursor', 'previousCursor'] as const) {
    const value = raw[field];
    if (value !== null && value !== undefined && typeof value !== 'string') {
      errors.push(domainError(field, `Sale page ${field} must be a string or null.`));
    } else {
      cursors[field] = value ?? null;
    }
  }

  if (errors.length > 0 || !content.ok || typeof size !== 'number') {
    return err(errors);
  }

  return ok({
    content: content.value,
    size,
    hasNext: flags['hasNext'],
    hasPrevious: flags['hasPrevious'],
    nextCursor: cursors['nextCursor'],
    previousCursor: cursors['previousCursor']
  });
}