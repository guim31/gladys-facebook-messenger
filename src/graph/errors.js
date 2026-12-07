// -----------------------------------------------------------------------------
// Error kinds of the integration, and the trigger reasons they fold into.
// Every failure the rest of the code reads carries one `kind`; the texts of
// each are in src/texts.js.
// -----------------------------------------------------------------------------

export const ERROR_KINDS = {
  // Configuration
  NOT_CONFIGURED: 'not_configured',
  INVALID_PAGE_ID: 'invalid_page_id',
  // Meta refuses the page token (the connection status turns red)
  TOKEN_REFUSED: 'token_refused',
  NOT_PAGE_TOKEN: 'not_page_token',
  WRONG_PAGE: 'wrong_page',
  PERMISSION_MISSING: 'permission_missing',
  PAGE_BLOCKED: 'page_blocked',
  // One recipient
  UNKNOWN_RECIPIENT: 'unknown_recipient',
  RECIPIENT_NOT_FOUND: 'recipient_not_found',
  OUTSIDE_WINDOW: 'outside_window',
  PERSON_UNAVAILABLE: 'person_unavailable',
  APP_IN_DEVELOPMENT: 'app_in_development',
  // The message
  EMPTY_MESSAGE: 'empty_message',
  TOO_LONG: 'too_long',
  INVALID_IMAGE: 'invalid_image',
  IMAGE_REFUSED: 'image_refused',
  REFUSED: 'refused',
  // Limits and network
  DAILY_LIMIT: 'daily_limit',
  RATE_LIMITED: 'rate_limited',
  UNAVAILABLE: 'unavailable',
  UNREACHABLE: 'unreachable',
  UNCERTAIN: 'uncertain',
  PARTIAL: 'partial',
};

// The page token itself is at fault: the connection status turns red.
export const ACCOUNT_KINDS = new Set([
  ERROR_KINDS.TOKEN_REFUSED,
  ERROR_KINDS.NOT_PAGE_TOKEN,
  ERROR_KINDS.WRONG_PAGE,
  ERROR_KINDS.PERMISSION_MISSING,
  ERROR_KINDS.PAGE_BLOCKED,
]);

// Errors about one recipient: their text names it.
export const RECIPIENT_KINDS = new Set([
  ERROR_KINDS.RECIPIENT_NOT_FOUND,
  ERROR_KINDS.OUTSIDE_WINDOW,
  ERROR_KINDS.PERSON_UNAVAILABLE,
  ERROR_KINDS.APP_IN_DEVELOPMENT,
]);

// The reasons of the `delivery_failed` trigger: a few families a scene can
// tell apart, rather than every kind.
export const FAILURE_REASONS = [
  'configuration',
  'token',
  'outside_window',
  'recipient',
  'message',
  'daily_limit',
  'rate_limited',
  'unavailable',
  'uncertain',
];

const REASON_OF_KIND = {
  [ERROR_KINDS.NOT_CONFIGURED]: 'configuration',
  [ERROR_KINDS.INVALID_PAGE_ID]: 'configuration',
  [ERROR_KINDS.TOKEN_REFUSED]: 'token',
  [ERROR_KINDS.NOT_PAGE_TOKEN]: 'token',
  [ERROR_KINDS.WRONG_PAGE]: 'token',
  [ERROR_KINDS.PERMISSION_MISSING]: 'token',
  [ERROR_KINDS.PAGE_BLOCKED]: 'token',
  [ERROR_KINDS.OUTSIDE_WINDOW]: 'outside_window',
  [ERROR_KINDS.UNKNOWN_RECIPIENT]: 'recipient',
  [ERROR_KINDS.RECIPIENT_NOT_FOUND]: 'recipient',
  [ERROR_KINDS.PERSON_UNAVAILABLE]: 'recipient',
  [ERROR_KINDS.APP_IN_DEVELOPMENT]: 'recipient',
  [ERROR_KINDS.EMPTY_MESSAGE]: 'message',
  [ERROR_KINDS.TOO_LONG]: 'message',
  [ERROR_KINDS.INVALID_IMAGE]: 'message',
  [ERROR_KINDS.IMAGE_REFUSED]: 'message',
  [ERROR_KINDS.REFUSED]: 'message',
  [ERROR_KINDS.DAILY_LIMIT]: 'daily_limit',
  [ERROR_KINDS.RATE_LIMITED]: 'rate_limited',
  [ERROR_KINDS.UNAVAILABLE]: 'unavailable',
  [ERROR_KINDS.UNREACHABLE]: 'unavailable',
  [ERROR_KINDS.UNCERTAIN]: 'uncertain',
  [ERROR_KINDS.PARTIAL]: 'unavailable',
};

/** The trigger reason of an error kind (`uncertain` for an unknown one). */
export const failureReason = (kind) => REASON_OF_KIND[kind] ?? 'uncertain';

export class GraphError extends Error {
  /**
   * @param {string} kind one of ERROR_KINDS
   * @param {string} message English, for the logs (never a token)
   * @param {object} [extra]
   * @param {number} [extra.status] HTTP status, when Meta answered
   * @param {number} [extra.code] Graph error code
   * @param {number} [extra.subcode] Graph error subcode
   * @param {string} [extra.detail] a short detail shown to the user (name, words of Meta…)
   * @param {boolean} [extra.tokenAccepted] Meta authenticated the request before
   *   refusing it (a recipient or message error): the page token works
   */
  constructor(kind, message, { status, code, subcode, detail, tokenAccepted = false } = {}) {
    super(message);
    this.name = 'GraphError';
    this.kind = kind;
    this.status = status;
    this.code = code;
    this.subcode = subcode;
    this.detail = detail;
    this.tokenAccepted = tokenAccepted;
    this.uncertain = kind === ERROR_KINDS.UNCERTAIN;
  }
}
