import { DomainError, domainError } from '../../domain/errors/domain-error';
import { Branch, createBranch } from '../../domain/models/branch.model';
import { err, ok, Result } from '../../domain/result';

/**
 * Maps a raw branches collection payload to validated domain branches.
 *
 * The payload must be an array; every element goes through
 * {@link createBranch}. Fail-fast for catalogs: if any element violates the
 * domain contract, none of them is delivered and every violation is returned
 * with its collection index for context.
 *
 * @param raw Raw `data` payload, typically the API response body.
 * @returns Successful result with the branches, or every violation found.
 */
export function mapBranches(raw: unknown): Result<Branch[], readonly DomainError[]> {
  if (!Array.isArray(raw)) {
    return err([domainError('branches', 'Branches payload must be an array.')]);
  }

  const branches: Branch[] = [];
  const errors: DomainError[] = [];

  raw.forEach((item, index) => {
    const mapped = createBranch(item);

    if (mapped.ok) {
      branches.push(mapped.value);
      return;
    }

    errors.push(
      ...mapped.error.map((error) => domainError(`branches[${index}].${error.field}`, error.message))
    );
  });

  if (errors.length > 0) {
    return err(errors);
  }

  return ok(branches);
}
