import { DomainError, domainError } from '../../domain/errors/domain-error';
import { Acquisition, createAcquisition } from '../../domain/models/acquisition.model';
import { err, ok, Result } from '../../domain/result';
import { isRecord } from '../../domain/validation/primitive.rules';
import { AcquisitionPage } from '../dto/acquisition-page.dto';

/**
 * Maps a raw acquisitions collection payload to validated domain acquisitions.
 *
 * The payload must be an array; every element goes through
 * {@link createAcquisition}. Fail-fast: if any element violates the domain
 * contract, none of them is delivered and every violation is returned with its
 * collection index for context.
 *
 * @param raw Raw `data` payload, typically the API response body.
 * @returns Successful result with the acquisitions, or every violation found.
 */
export function mapAcquisitions(raw: unknown): Result<Acquisition[], readonly DomainError[]> {
  if (!Array.isArray(raw)) {
    return err([domainError('acquisitions', 'Acquisitions payload must be an array.')]);
  }

  const acquisitions: Acquisition[] = [];
  const errors: DomainError[] = [];

  raw.forEach((item, index) => {
    const mapped = createAcquisition(item);

    if (mapped.ok) {
      acquisitions.push(mapped.value);
      return;
    }

    errors.push(
      ...mapped.error.map((error) => domainError(`acquisitions[${index}].${error.field}`, error.message))
    );
  });

  if (errors.length > 0) {
    return err(errors);
  }

  return ok(acquisitions);
}

/**
 * Maps a raw cursor-paginated acquisitions payload to a validated {@link AcquisitionPage}.
 *
 * The payload must be an object whose {@code content} is a valid acquisitions
 * array, whose {@code size} is a finite number, whose {@code hasNext} and
 * {@code hasPrevious} flags are booleans and whose cursors are strings or
 * null. Every violation is accumulated before failing.
 *
 * @param raw Raw `data` payload of the paged endpoint.
 * @returns Successful result with the page, or every violation found.
 */
export function mapAcquisitionPage(raw: unknown): Result<AcquisitionPage, readonly DomainError[]> {
  if (!isRecord(raw)) {
    return err([domainError('page', 'Acquisition page payload must be an object.')]);
  }

  const errors: DomainError[] = [];
  const content = mapAcquisitions(raw['content']);

  if (!content.ok) {
    errors.push(...content.error);
  }

  const size = raw['size'];
  if (typeof size !== 'number' || !Number.isFinite(size)) {
    errors.push(domainError('size', 'Acquisition page size must be a finite number.'));
  }

  const flags: Record<'hasNext' | 'hasPrevious', boolean> = { hasNext: false, hasPrevious: false };
  for (const field of ['hasNext', 'hasPrevious'] as const) {
    const value = raw[field];
    if (typeof value !== 'boolean') {
      errors.push(domainError(field, `Acquisition page ${field} must be a boolean.`));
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
      errors.push(domainError(field, `Acquisition page ${field} must be a string or null.`));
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
