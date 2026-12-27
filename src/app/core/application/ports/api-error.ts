/**
 * Maps stable backend error codes to i18n dictionary keys.
 *
 * The backend returns these codes in the API error `message` so the frontend
 * can resolve the localized text from `assets/i18n/es.json`.
 */
export const API_ERROR_MESSAGE_KEYS: Readonly<Record<string, string>> = {
  BRANCH_WITH_STOCK_ERROR: 'BRANCH_CATALOG.MESSAGES.ERROR_DELETING_WITH_STOCK',
  PAYMENT_METHOD_DEFAULT_CANNOT_BE_DELETED: 'PAYMENT_METHOD_CATALOG.MESSAGES.ERROR_DELETING_DEFAULT',
  CODIGO_DB_NO_TRANSACTIONS: 'COMMON.ERRORS.DB_NO_TRANSACTIONS'
};

/**
 * Extracts a human-readable message from an HTTP error response.
 *
 * Replicates the legacy extraction used across components: the backend error
 * body (`error.error`) is inspected for a truthy string `message`; anything
 * else falls back to the provided default message. When a translator is
 * supplied, known backend error codes are resolved to their localized text.
 *
 * Note: legacy call sites used `error.error?.message ?? fallback` (truthy
 * check), so empty or non-string messages always resolved to the fallback.
 * This function preserves that observable behavior.
 *
 * @param error Error thrown by HttpClient (typically `HttpErrorResponse`).
 * @param fallbackMessage Default message when the body carries no usable text.
 * @param translate Optional i18n lookup used for known backend error codes.
 * @returns The extracted message, its translation, or the fallback.
 */
export function extractApiErrorMessage(
  error: unknown,
  fallbackMessage: string,
  translate?: (key: string) => string
): string {
  const candidate = error as { error?: unknown } | null | undefined;
  const body: unknown = candidate?.error;

  if (body && typeof body === 'object' && 'message' in body) {
    const message = (body as { message?: unknown }).message;
    if (typeof message === 'string' && message) {
      if (translate && Object.prototype.hasOwnProperty.call(API_ERROR_MESSAGE_KEYS, message)) {
        return translate(API_ERROR_MESSAGE_KEYS[message]);
      }
      return message;
    }
  }

  return fallbackMessage;
}
