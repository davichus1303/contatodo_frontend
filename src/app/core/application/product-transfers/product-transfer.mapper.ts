import { DomainError, domainError } from '../../domain/errors/domain-error';
import { ProductTransfer, createProductTransfer } from '../../domain/models/product-transfer.model';
import { err, ok, Result } from '../../domain/result';
import { isBoolean, isFiniteNumber, isRecord } from '../../domain/validation/primitive.rules';
import { ProductTransferPage } from '../dto/product-transfer-page.dto';
import { PRODUCT_TRANSFERS_CONSTANTS } from '@shared/constants/product-transfers.constants';

const ERRORS = PRODUCT_TRANSFERS_CONSTANTS.MAPPER.ERRORS;

/**
 * Maps a raw product transfer collection payload to validated domain transfers.
 *
 * The payload must be an array and every element goes through
 * {@link createProductTransfer}. All violations are accumulated with their
 * collection index before failing.
 *
 * @param raw Raw `data` payload, typically the API response body.
 * @param field Field name used to prefix violations, so a page can report `content` errors.
 * @returns Successful result with the transfers, or every violation found.
 */
export function mapProductTransfers(
  raw: unknown,
  field = 'productTransfers'
): Result<ProductTransfer[], readonly DomainError[]> {
  if (!Array.isArray(raw)) {
    return err([domainError(field, ERRORS.COLLECTION_MUST_BE_ARRAY)]);
  }

  const transfers: ProductTransfer[] = [];
  const errors: DomainError[] = [];

  raw.forEach((item, index) => {
    const mapped = createProductTransfer(item);
    if (mapped.ok) {
      transfers.push(mapped.value);
      return;
    }
    errors.push(
      ...mapped.error.map((error) => domainError(`${field}[${index}].${error.field}`, error.message))
    );
  });

  if (errors.length > 0) {
    return err(errors);
  }

  return ok(transfers);
}

/**
 * Maps a raw cursor-paginated product transfer payload to a validated page.
 *
 * The payload must be an object with a valid `content` array, a finite `size`,
 * boolean navigation flags and string-or-null cursors. Every violation is
 * accumulated before failing.
 *
 * @param raw Raw `data` payload of the paged endpoint.
 * @returns Successful result with the page, or every violation found.
 */
export function mapProductTransferPage(raw: unknown): Result<ProductTransferPage, readonly DomainError[]> {
  if (!isRecord(raw)) {
    return err([domainError('page', ERRORS.PAGE_PAYLOAD_MUST_BE_OBJECT)]);
  }

  const errors: DomainError[] = [];
  const content = mapProductTransfers(raw['content'], 'content');
  if (!content.ok) {
    errors.push(...content.error);
  }

  const size = raw['size'];
  if (!isFiniteNumber(size)) {
    errors.push(domainError('size', ERRORS.PAGE_SIZE_MUST_BE_FINITE_NUMBER));
  }

  const flags = mapPageFlags(raw, errors);
  const cursors = mapPageCursors(raw, errors);

  if (errors.length > 0 || !content.ok || !isFiniteNumber(size)) {
    return err(errors);
  }

  return ok({ content: content.value, size, ...flags, ...cursors });
}

/**
 * Validates the boolean navigation flags of a page payload.
 *
 * @param raw Page payload record.
 * @param errors Collector that accumulates every violation found.
 * @returns Flag values, defaulting to false for invalid entries.
 */
function mapPageFlags(
  raw: Record<string, unknown>,
  errors: DomainError[]
): Pick<ProductTransferPage, 'hasNext' | 'hasPrevious'> {
  const flags: Pick<ProductTransferPage, 'hasNext' | 'hasPrevious'> = {
    hasNext: false,
    hasPrevious: false
  };
  for (const field of ['hasNext', 'hasPrevious'] as const) {
    const value = raw[field];
    if (!isBoolean(value)) {
      errors.push(domainError(field, ERRORS.PAGE_FIELD_MUST_BE_BOOLEAN(field)));
    } else {
      flags[field] = value;
    }
  }
  return flags;
}

/**
 * Validates the keyset cursors of a page payload.
 *
 * @param raw Page payload record.
 * @param errors Collector that accumulates every violation found.
 * @returns Cursor values, defaulting to null for absent or invalid entries.
 */
function mapPageCursors(
  raw: Record<string, unknown>,
  errors: DomainError[]
): Pick<ProductTransferPage, 'nextCursor' | 'previousCursor'> {
  const cursors: Pick<ProductTransferPage, 'nextCursor' | 'previousCursor'> = {
    nextCursor: null,
    previousCursor: null
  };
  for (const field of ['nextCursor', 'previousCursor'] as const) {
    const value = raw[field];
    if (value !== null && value !== undefined && typeof value !== 'string') {
      errors.push(domainError(field, ERRORS.PAGE_FIELD_MUST_BE_STRING_OR_NULL(field)));
    } else {
      cursors[field] = value ?? null;
    }
  }
  return cursors;
}
