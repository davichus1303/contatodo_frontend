import { GENERAL_CONSTANTS } from './general.constants';

/**
 * Constants for the product transfer module.
 */
export const PRODUCT_TRANSFERS_CONSTANTS = {
  ROUTE: '/product-transfer',
  ROUTE_SEGMENTS: {
    NEW: 'new',
    EDIT: 'edit'
  },
  PAGINATION: {
    DEFAULT_PAGE_SIZE: GENERAL_CONSTANTS.PAGINATION.PAGE_SIZE,
    PAGE_SIZE_OPTIONS: GENERAL_CONSTANTS.PAGINATION.PAGE_SIZE_OPTIONS,
    DIRECTION: {
      NEXT: 'next',
      PREVIOUS: 'previous'
    }
  },
  QUANTITY: {
    DEFAULT: 1,
    MIN: 1
  },
  DISPLAY: {
    EMPTY_VALUE: '—'
  },
  SEARCH: {
    DEBOUNCE_MS: GENERAL_CONSTANTS.SEARCH.DEBOUNCE_MS,
    MAX_NAME_RESULTS: 3
  },
  CARD: {
    MAX_VISIBLE_PRODUCTS: 3
  },
  SORT: {
    BY: 'date',
    DIRECTION: 'desc'
  },
  MESSAGES: {
    CREATED: 'PRODUCT_TRANSFERS.CREATED',
    UPDATED: 'PRODUCT_TRANSFERS.UPDATED',
    DELETED: 'PRODUCT_TRANSFERS.DELETED',
    ERROR_LOADING_COMPANIES: 'PRODUCT_TRANSFERS.ERROR_LOADING_COMPANIES',
    ERROR_LOADING_BRANCHES: 'PRODUCT_TRANSFERS.ERROR_LOADING_BRANCHES',
    ERROR_LOADING_TRANSFERS: 'PRODUCT_TRANSFERS.ERROR_LOADING_TRANSFERS',
    ERROR_LOADING_PRODUCTS: 'PRODUCT_TRANSFERS.ERROR_LOADING_PRODUCTS',
    ERROR_LOADING_UNITS: 'PRODUCT_TRANSFERS.ERROR_LOADING_UNITS',
    ERROR_LOADING_TRANSFER: 'PRODUCT_TRANSFERS.ERROR_LOADING_TRANSFER',
    ERROR_CREATING: 'PRODUCT_TRANSFERS.ERROR_CREATING',
    ERROR_UPDATING: 'PRODUCT_TRANSFERS.ERROR_UPDATING',
    ERROR_DELETING: 'PRODUCT_TRANSFERS.ERROR_DELETING',
    NO_BRANCHES: 'PRODUCT_TRANSFERS.NO_BRANCHES'
  },
  TITLES: {
    CREATE: 'PRODUCT_TRANSFERS.CREATE.TITLE',
    EDIT: 'PRODUCT_TRANSFERS.EDIT.TITLE'
  },
  DIALOGS: {
    CONFIRM: {
      TITLE: 'PRODUCT_TRANSFERS.CONFIRM.TITLE',
      MESSAGE: 'PRODUCT_TRANSFERS.CONFIRM.MESSAGE',
      CANCEL: 'PRODUCT_TRANSFERS.ACTIONS.CANCEL',
      CONFIRM: 'PRODUCT_TRANSFERS.ACTIONS.TRANSFER'
    },
    CANCEL: {
      TITLE: 'PRODUCT_TRANSFERS.CANCEL.TITLE',
      MESSAGE: 'PRODUCT_TRANSFERS.CANCEL.MESSAGE',
      KEEP: 'PRODUCT_TRANSFERS.CANCEL.KEEP',
      DISCARD: 'PRODUCT_TRANSFERS.CANCEL.DISCARD'
    },
    DELETE: {
      TITLE: 'PRODUCT_TRANSFERS.DELETE.TITLE',
      MESSAGE: 'PRODUCT_TRANSFERS.DELETE.MESSAGE',
      CANCEL: 'PRODUCT_TRANSFERS.ACTIONS.CANCEL',
      CONFIRM: 'PRODUCT_TRANSFERS.ACTIONS.DELETE'
    },
    DETAILS: {
      WIDTH: '760px',
      MAX_WIDTH: '95vw'
    }
  },
  MODEL: {
    ERRORS: {
      ITEM_PAYLOAD_MUST_BE_OBJECT: 'Product transfer item payload must be an object.',
      ITEM_FIELD_MUST_BE_NON_EMPTY_STRING: (field: string) =>
        `Product transfer item ${field} must be a non-empty string.`,
      ITEM_QUANTITY_MUST_BE_POSITIVE_INTEGER: 'Product transfer item quantity must be a positive integer.',
      ITEM_FIELD_MUST_BE_STRING_WHEN_PRESENT: (field: string) =>
        `Product transfer item ${field} must be a string when present.`,
      PAYLOAD_MUST_BE_OBJECT: 'Product transfer payload must be an object.',
      ID_MUST_BE_NON_EMPTY_STRING: 'Product transfer id must be a non-empty string.',
      FIELD_MUST_BE_STRING_WHEN_PRESENT: (field: string) =>
        `Product transfer ${field} must be a string when present.`,
      IS_DELETED_MUST_BE_BOOLEAN: 'Product transfer isDeleted must be a boolean when present.',
      PRODUCTS_MUST_BE_ARRAY: 'Product transfer products must be an array.'
    }
  },
  MAPPER: {
    ERRORS: {
      COLLECTION_MUST_BE_ARRAY: 'Product transfers payload must be an array.',
      PAGE_PAYLOAD_MUST_BE_OBJECT: 'Product transfer page payload must be an object.',
      PAGE_SIZE_MUST_BE_FINITE_NUMBER: 'Product transfer page size must be a finite number.',
      PAGE_FIELD_MUST_BE_BOOLEAN: (field: string) =>
        `Product transfer page ${field} must be a boolean.`,
      PAGE_FIELD_MUST_BE_STRING_OR_NULL: (field: string) =>
        `Product transfer page ${field} must be a string or null.`
    }
  }
} as const;
