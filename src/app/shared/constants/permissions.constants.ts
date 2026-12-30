/**
 * Role and permission constants derived from the session JWT claims.
 */
export const PERMISSIONS_CONSTANTS = {
  ROLES: {
    /** Role claim value emitted by the backend for the root role. */
    ROOT_CLAIM: 'ROOT',
    /** Display name of the root role as configured in the backend. */
    ROOT_NAME: 'Root',
    /** Lowercase role names treated as administrator in the backend. */
    ADMIN_NAMES: ['admin', 'administrador'] as readonly string[]
  }
};
