/**
 * General constants used across the application.
 */
export const GENERAL_CONSTANTS = {
  // Snackbar
  SNACKBAR: {
    CLOSE_BUTTON: 'Close',
    DURATION: 3000
  },
  // Currency
  CURRENCY: {
    LOCALE: 'es-PE',
    CURRENCY_CODE: 'PEN'
  },
  // Table column definitions shared by sales views
  TABLE_COLUMNS: {
    SALE: ['quantity', 'product', 'promotion', 'price'],
    PRODUCT_TRANSFER: ['quantity', 'product', 'unit', 'origin', 'destination']
  },
  // HTTP path segments, query parameters and headers shared across application services
  HTTP: {
    SEGMENTS: {
      CONTACTS: 'contacts',
      ME: 'me',
      PASSWORD: 'password'
    },
    HEADERS: {
      USER_OID: 'userOid'
    },
    VALUES: {
      TRUE: 'true'
    },
    PARAMS: {
      COMPANY_OID: 'companyOid',
      BRANCH_OID: 'branchOid',
      START_DATE: 'startDate',
      END_DATE: 'endDate',
      CURSOR: 'cursor',
      DIRECTION: 'direction',
      SIZE: 'size',
      SORT_BY: 'sortBy',
      SORT_DIRECTION: 'sortDirection',
      PRODUCT_NAME: 'productName',
      ALL_BRANCHES: 'allBranches',
      WITHOUT_BRANCH: 'withoutBranch'
    }
  },
  // Pagination defaults shared by list views
  PAGINATION: {
    PAGE_SIZE: 10,
    PAGE_SIZE_OPTIONS: [5, 10, 20, 50]
  },
  // Search defaults shared by list views
  SEARCH: {
    DEBOUNCE_MS: 300
  },
  // Strings
  EMPTY: '',
  // Permission flags a role can hold over a module
  PERMISSION_FLAGS: {
    CREATE: 'create',
    UPDATE: 'update',
    DELETE: 'delete',
    VIEW: 'view'
  } as const,
  // Persistence keys owned by the application layer
  STORAGE: {
    AUTH_TOKEN: 'auth_token',
    USER_INFO: 'user_info',
    FIRST_LOGIN_COMPLETED: 'first_login_completed',
    SELECTED_COMPANY_OID: 'selected_company_oid'
  },
  // Numbers
  NUMBERS: {
    ZERO: 0,
    ONE: 1
  },
  // JWT parsing and claims validation
  JWT: {
    ERRORS: {
      INVALID_TOKEN: 'Invalid JWT token.',
      PAYLOAD_NOT_OBJECT: 'JWT payload must be an object.',
      SUBJECT_NOT_NON_EMPTY_STRING: 'JWT subject must be a non-empty string.',
      FIELD_NOT_STRING: 'JWT {field} must be a string when present.',
      PERMISSION_OF_ROLE_NOT_ARRAY: 'JWT permissionOfRole must be an array.',
      PERMISSION_MODULE_REQUIRED: 'Permission must reference a module.',
      PERMISSION_FLAGS_MUST_BE_BOOLEANS: 'Permission flags must be booleans.'
    },
    SEGMENT_SEPARATOR: '.',
    MIN_SEGMENTS: 2,
    PAYLOAD_SEGMENT: 1,
    BASE64_URL_SAFE: {
      DASH: '-',
      PLUS: '+',
      UNDERSCORE: '_',
      SLASH: '/'
    },
    PADDING: {
      MODULUS: 4,
      CHAR: '='
    },
    UTF8_ENCODING: {
      PREFIX: '%',
      HEX_RADIX: 16,
      HEX_PAD_LENGTH: 2,
      HEX_FILL: '0'
    }
  }
};
