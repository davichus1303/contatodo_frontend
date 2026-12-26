/**
 * Constants for the Acquisitions module.
 */
import { GENERAL_CONSTANTS } from '@shared/constants/general.constants';

export const ACQUISITIONS_CONSTANTS = {
  MESSAGES: {
    ERROR_LOADING_ACQUISITIONS: 'Error loading acquisitions',
    ERROR_LOADING_PRODUCTS: 'Error loading products',
    ERROR_LOADING_UNITS: 'Error loading units of measure',
    ERROR_LOADING_BRANCHES: 'Error loading branches',
    ACQUISITION_REGISTERED_SUCCESSFULLY: 'Acquisition registered successfully',
    ERROR_REGISTERING_ACQUISITION: 'Error registering acquisition'
  },
  DATE: {
    DEFAULT_START_HOUR: 7,
    DEFAULT_START_MINUTE: 0,
    DEFAULT_START_SECOND: 0,
    DEFAULT_END_HOUR: 23,
    DEFAULT_END_MINUTE: 59,
    DEFAULT_END_SECOND: 59,
    DEFAULT_END_MILLISECOND: 999
  },
  DIALOG: {
    WIDTH: '320px',
    FOCUS_DELAY_MS: 100
  },
  SEARCH: {
    DEBOUNCE_MS: GENERAL_CONSTANTS.SEARCH.DEBOUNCE_MS,
    MAX_NAME_RESULTS: 5,
    /** Minimum digits for a search term to be treated as a scanned barcode. */
    SCANNED_CODE_MIN_LENGTH: 6
  },
  PAGINATION: {
    DEFAULT_PAGE_SIZE: GENERAL_CONSTANTS.PAGINATION.PAGE_SIZE,
    PAGE_SIZE_OPTIONS: GENERAL_CONSTANTS.PAGINATION.PAGE_SIZE_OPTIONS
  },
  NUMBERS: {
    ZERO: 0,
    ONE: 1
  },
  STRINGS: {
    EMPTY: ''
  }
};
