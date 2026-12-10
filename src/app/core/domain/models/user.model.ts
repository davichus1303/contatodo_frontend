import { DomainError, domainError } from '../errors/domain-error';
import { isValidEmail } from '../validation/email.rule';
import { err, ok, Result } from '../result';
import { isBoolean, isNonEmptyString, isRecord, optionalString } from '../validation/primitive.rules';
import { createRole, Role } from './role.model';
import { Company, createCompany } from './company.model';

/**
 * Branch reference resolved alongside a user by the backend.
 */
export interface UserBranch {
  readonly oid: string;
  readonly name: string;
}

/**
 * Authenticated user information stored with the session.
 *
 * When a user is listed in the users catalog or read as the current profile the
 * backend also resolves its related {@link Role}, {@link Company} and branch;
 * the login response leaves them undefined.
 */
export interface User {
  readonly id: string;
  readonly userName: string;
  readonly email: string;
  readonly name: string;
  readonly phoneNumber?: string | null;
  readonly companyOid?: string | null;
  readonly branchOid?: string | null;
  readonly createdDate: string;
  readonly updatedDate: string;
  readonly active: boolean;
  readonly isFirstLogin?: boolean;
  readonly role?: Role | null;
  readonly company?: Company | null;
  readonly branch?: UserBranch | null;
}

/**
 * Builds a validated {@link User} from raw transport data.
 *
 * Load-bearing invariants are enforced: the payload must be an object,
 * `id`/`userName`/`name` must be non-empty strings and `email` must be a
 * valid email address. Text fields are normalized (trimmed), the optional
 * `phoneNumber` collapses to `undefined` when absent and the status flag is
 * coerced to a boolean. Embedded role and company objects, when present, are
 * themselves validated.
 *
 * @param raw Raw payload, typically the `user` field of the login response.
 * @returns Successful result with the user, or every violation found.
 */
export function createUser(raw: unknown): Result<User, readonly DomainError[]> {
  if (!isRecord(raw)) {
    return err([domainError('user', 'User payload must be an object.')]);
  }

  const errors: DomainError[] = [];

  if (!isNonEmptyString(raw['id'])) {
    errors.push(domainError('id', 'User id must be a non-empty string.'));
  }
  if (!isValidEmail(raw['email'])) {
    errors.push(domainError('email', 'User email must be a valid email address.'));
  }
  if (!isNonEmptyString(raw['userName'])) {
    errors.push(domainError('userName', 'User userName must be a non-empty string.'));
  }
  if (!isNonEmptyString(raw['name'])) {
    errors.push(domainError('name', 'User name must be a non-empty string.'));
  }
  for (const field of ['createdDate', 'updatedDate', 'phoneNumber', 'branchOid'] as const) {
    const value = raw[field];
    if (value !== undefined && value !== null && typeof value !== 'string') {
      errors.push(domainError(field, `User ${field} must be a string when present.`));
    }
  }
  const active = raw['active'];
  if (active !== undefined && active !== null && !isBoolean(active)) {
    errors.push(domainError('active', 'User active must be a boolean when present.'));
  }

  let role: Role | null | undefined;
  const rawRole = raw['role'];
  if (rawRole === undefined) {
    role = undefined;
  } else if (rawRole === null) {
    role = null;
  } else {
    const mappedRole = createRole(rawRole);
    if (mappedRole.ok) {
      role = mappedRole.value;
    } else {
      errors.push(...mappedRole.error.map((error) => domainError(`role.${error.field}`, error.message)));
    }
  }

  let company: Company | null | undefined;
  const rawCompany = raw['company'];
  if (rawCompany === undefined) {
    company = undefined;
  } else if (rawCompany === null) {
    company = null;
  } else {
    const mappedCompany = createCompany(rawCompany);
    if (mappedCompany.ok) {
      company = mappedCompany.value;
    } else {
      errors.push(...mappedCompany.error.map((error) => domainError(`company.${error.field}`, error.message)));
    }
  }

  let branch: UserBranch | null | undefined;
  const rawBranch = raw['branch'];
  if (rawBranch === undefined) {
    branch = undefined;
  } else if (rawBranch === null) {
    branch = null;
  } else if (
    isRecord(rawBranch) &&
    isNonEmptyString(rawBranch['oid']) &&
    isNonEmptyString(rawBranch['name'])
  ) {
    branch = {
      oid: (rawBranch['oid'] as string).trim(),
      name: (rawBranch['name'] as string).trim()
    };
  } else {
    errors.push(domainError('branch', 'User branch must carry a non-empty oid and name.'));
  }

  if (errors.length > 0) {
    return err(errors);
  }

  return ok({
    id: (raw['id'] as string).trim(),
    userName: (raw['userName'] as string).trim(),
    email: (raw['email'] as string).trim(),
    name: (raw['name'] as string).trim(),
    phoneNumber: optionalString(raw['phoneNumber']),
    companyOid: optionalString(raw['companyOid']),
    branchOid: optionalString(raw['branchOid']),
    createdDate: optionalString(raw['createdDate']) ?? '',
    updatedDate: optionalString(raw['updatedDate']) ?? '',
    active: raw['active'] === true,
    isFirstLogin: raw['isFirstLogin'] === true || raw['firstLogin'] === true,
    role,
    company,
    branch
  });
}
