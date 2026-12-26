/**
 * This file contains constants for API routes used in the application.
 * The constants are constructed based on environment variables or default values.
 */
const getEnvValue = (key: string, fallback: string): string => {
  const envFromWindow =
    typeof window !== 'undefined' && (window as any)['env']?.[key];
  if (envFromWindow) {
    return envFromWindow;
  }

  const envFromProcess =
    typeof globalThis !== 'undefined' && (globalThis as any).process?.env?.[key];
  if (envFromProcess) {
    return envFromProcess;
  }

  return fallback;
};

export const BASE_URL = getEnvValue('BASE_URL', 'http://localhost:8081');
export const SLASH = getEnvValue('SLASH', '/');
export const PRODUCTS = getEnvValue('PRODUCTS', 'products');
export const SALES = getEnvValue('SALES', 'sales');
export const ACQUISITIONS = getEnvValue('ACQUISITIONS', 'acquisitions');
export const ACQUISITION_TYPES = getEnvValue('ACQUISITION_TYPES', 'acquisition-types');
export const EXPENSES = getEnvValue('EXPENSES', 'expenses');
export const ROLES = getEnvValue('ROLES', 'roles');
export const MODULES = getEnvValue('MODULES', 'modules');
export const USERS = getEnvValue('USERS', 'users');
export const COMPANIES = getEnvValue('COMPANIES', 'companies');
export const UNIT_OF_MEASURES = getEnvValue('UNIT_OF_MEASURES', 'units-of-measure');
export const DEALS = getEnvValue('DEALS', 'deals');
export const BRANCH = getEnvValue('BRANCH', 'branch');
export const PRODUCT_TRANSFER = getEnvValue('PRODUCT_TRANSFER', 'product-transfer');
export const PAYMENT_METHOD = getEnvValue('PAYMENT_METHOD', 'payment-method');
export const PAYMENT_METHODS = getEnvValue('PAYMENT_METHODS', 'payment-methods');

export const PRODUCTS_URL = `${BASE_URL}${SLASH}${PRODUCTS}`;
export const SALES_URL = `${BASE_URL}${SLASH}${SALES}`;
export const ACQUISITIONS_URL = `${BASE_URL}${SLASH}${ACQUISITIONS}`;
export const ACQUISITION_TYPES_URL = `${BASE_URL}${SLASH}${ACQUISITION_TYPES}`;
export const EXPENSES_URL = `${BASE_URL}${SLASH}${EXPENSES}`;
export const ROLES_URL = `${BASE_URL}${SLASH}${ROLES}`;
export const MODULES_URL = `${BASE_URL}${SLASH}${MODULES}`;
export const USERS_URL = `${BASE_URL}${SLASH}${USERS}`;
export const COMPANIES_URL = `${BASE_URL}${SLASH}${COMPANIES}`;
export const UNIT_OF_MEASURES_URL = `${BASE_URL}${SLASH}${UNIT_OF_MEASURES}`;
export const DEALS_URL = `${BASE_URL}${SLASH}${DEALS}`;
export const BRANCHES_URL = `${BASE_URL}${SLASH}${BRANCH}`;
export const PAYMENT_METHOD_URL = `${BASE_URL}${SLASH}${PAYMENT_METHOD}`;
export const PAYMENT_METHODS_URL = `${BASE_URL}${SLASH}${PAYMENT_METHODS}`;
export const ACTIVE_PAYMENT_METHODS_URL = `${PAYMENT_METHODS_URL}${SLASH}active`;
export const PRODUCT_TRANSFERS_URL = `${BASE_URL}${SLASH}${PRODUCT_TRANSFER}`;
