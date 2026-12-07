// -----------------------------------------------------------------------------
// Integration configuration (the `config_schema` of the manifest) and the
// per-user "My account" values (`contact_schema`), normalized so the rest of
// the code never deals with `undefined` or stray spaces.
//
// A recipient is a PSID (page-scoped ID): the number Messenger gives a person
// for one page, once they wrote to it. It is digits only, so "Name = PSID"
// reads without ambiguity.
// -----------------------------------------------------------------------------

export const LANGUAGES = ['en', 'fr', 'de', 'es'];

// Bounds of the daily cap (number field of the manifest).
export const DAILY_LIMIT_MIN = 1;
export const DAILY_LIMIT_MAX = 10000;

// More recipients in one configuration is a typing mistake, not a household.
export const MAX_RECIPIENTS = 20;
export const MAX_NAME_LENGTH = 40;

// PSIDs are 15 to 17 digits today; the bounds are wide.
const PSID_PATTERN = /^\d{5,30}$/;
const PAGE_ID_PATTERN = /^\d{5,30}$/;
// A page token is printable ASCII: one pasted with a space or a line break
// cannot go in a header.
const TOKEN_PATTERN = /^[\x21-\x7e]+$/;

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest (test/manifest.test.js).
export const DEFAULT_CONFIG = {
  page_token: '',
  page_id: '',
  recipients: '',
  daily_limit: 100,
  language: 'fr',
};

const trimmed = (value) => (typeof value === 'string' ? value.trim() : '');

export const isPsid = (value) => PSID_PATTERN.test(value);

/** A PSID shown where no name was given: its last 4 digits. */
export const psidLabel = (psid) => `…${psid.slice(-4)}`;

/**
 * The recipient list typed by the user: entries separated by semicolons or new
 * lines, each `Name = PSID`. Names are matched without case.
 * @param {unknown} value
 * @returns {{ recipients: Array<{ name: string, psid: string }>, errors: string[] }}
 */
export function parseRecipients(value) {
  const recipients = [];
  const errors = [];
  const entries = trimmed(value)
    .split(/[\n;]+/)
    .map((entry) => entry.trim())
    .filter(Boolean);
  for (const entry of entries) {
    const index = entry.indexOf('=');
    const name = index === -1 ? '' : entry.slice(0, index).trim();
    const psid = index === -1 ? '' : entry.slice(index + 1).trim();
    const shown = (name || entry).slice(0, MAX_NAME_LENGTH);
    if (!name || name.length > MAX_NAME_LENGTH || !isPsid(psid)) {
      errors.push(shown);
    } else if (recipients.some((known) => known.name.toLowerCase() === name.toLowerCase())) {
      errors.push(shown);
    } else {
      recipients.push({ name, psid });
    }
  }
  if (recipients.length > MAX_RECIPIENTS) {
    errors.push(...recipients.splice(MAX_RECIPIENTS).map(({ name }) => name));
  }
  return { recipients, errors };
}

/**
 * The recipient a scene or a user asks for: a name of the list (any case), or
 * a PSID typed directly.
 * @param {unknown} value
 * @param {Array<{ name: string, psid: string }>} recipients
 * @returns {{ name: string, psid: string }|null}
 */
export function resolveRecipient(value, recipients) {
  const text = trimmed(value);
  if (text === '') {
    return null;
  }
  const byName = recipients.find((entry) => entry.name.toLowerCase() === text.toLowerCase());
  if (byName) {
    return byName;
  }
  if (!isPsid(text)) {
    return null;
  }
  return recipients.find((entry) => entry.psid === text) ?? { name: psidLabel(text), psid: text };
}

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} [raw] config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const config = raw ?? {};
  const { recipients, errors } = parseRecipients(config.recipients);
  const limit = Number(config.daily_limit);
  const pageId = trimmed(config.page_id);
  const token = trimmed(config.page_token);
  return {
    page_token: token,
    token_valid: token === '' || TOKEN_PATTERN.test(token),
    page_id: pageId,
    page_id_valid: pageId === '' || PAGE_ID_PATTERN.test(pageId),
    recipients,
    recipient_errors: errors,
    daily_limit:
      Number.isFinite(limit) && limit >= DAILY_LIMIT_MIN && config.daily_limit !== ''
        ? Math.min(Math.floor(limit), DAILY_LIMIT_MAX)
        : DEFAULT_CONFIG.daily_limit,
    language: LANGUAGES.includes(config.language) ? config.language : DEFAULT_CONFIG.language,
  };
}

/**
 * The "My account" values of one user, as Gladys hands them to onSendMessage.
 * @param {Record<string, unknown>} [contact]
 * @returns {{ recipient: string }}
 */
export function normalizeContact(contact = {}) {
  return { recipient: trimmed((contact ?? {}).recipient) };
}
