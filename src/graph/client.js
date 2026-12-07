// -----------------------------------------------------------------------------
// Client of the Messenger Platform Send API, on the Graph API of Meta:
//
//   POST https://graph.facebook.com/v24.0/{page-id | me}/messages
//   Authorization: Bearer <page access token>
//   { recipient: { id: <PSID> }, messaging_type: "UPDATE" | "MESSAGE_TAG",
//     tag?, message: { text } | { attachment: { type: "image", payload } } }
//   → 200 { recipient_id, message_id }
//
//   GET /me?fields=id,name,category                  who the token speaks for
//   GET /{page-id | me}/conversations?platform=messenger&fields=participants,updated_time
//                                                    the people who wrote to the page
//
// The token travels in the Authorization header (the Graph API takes it
// there as well as in `access_token`): never in a URL a log could print.
//
// Errors follow the Graph format,
//   { error: { message, type, code, error_subcode?, fbtrace_id } }
// with the codes of the Messenger Platform documentation:
//   190 (HTTP 401)            invalid or expired token (observed on 07/12/2026,
//                             test/fixtures/graph/)
//   10 / 2018278              message sent outside the 24-hour window
//   551, 200 / 1545041        this person isn't available right now
//   10 / 2018108              this person isn't receiving messages from the page
//   100 / 2018001             no matching user found (a wrong PSID)
//   200 / 2018028, 2018027    app in development: only its admins, developers
//                             and testers can be messaged
//   10, 200..299 (no subcode) permission missing (pages_messaging)
//   368                       page temporarily blocked for policy reasons
//   4, 17, 32, 613, 80006     rate limits
//   1, 2, 1200, 2022, 5xx     temporary failures
// -----------------------------------------------------------------------------

import { ERROR_KINDS, GraphError } from './errors.js';
import { httpRequest, multipart } from './http.js';

export const GRAPH_VERSION = 'v24.0';
export const API_ROOT = `https://graph.facebook.com/${GRAPH_VERSION}`;

const RATE_LIMIT_CODES = new Set([4, 17, 32, 613, 80006]);
const TEMPORARY_CODES = new Set([1, 2, 1200, 2022]);
const APP_IN_DEVELOPMENT_SUBCODES = new Set([2018027, 2018028]);

const parseJson = (body) => {
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
};

/**
 * The error of a Graph answer that is not a success.
 * @param {{ status: number, body: string }} response
 */
export function graphError({ status, body }) {
  const error = parseJson(body)?.error ?? {};
  const code = Number.isInteger(error.code) ? error.code : undefined;
  const subcode = Number.isInteger(error.error_subcode) ? error.error_subcode : undefined;
  const text = typeof error.message === 'string' ? error.message : '';
  const label = `HTTP ${status}${code === undefined ? '' : ` #${code}`}${subcode ? `/${subcode}` : ''}`;
  const make = (kind, extra = {}) =>
    new GraphError(kind, `Meta refused the request (${label}): ${text}`.slice(0, 300), {
      status,
      code,
      subcode,
      ...extra,
    });
  // These refusals come after Meta accepted the token: they prove it works
  // (a rate limit or a 5xx proves nothing).
  const accepted = { tokenAccepted: true };

  if (code === 190 || code === 102 || (status === 401 && code === undefined)) {
    return make(ERROR_KINDS.TOKEN_REFUSED, { detail: text.slice(0, 80) || label });
  }
  if (subcode === 2018278 || subcode === 2018065) {
    return make(ERROR_KINDS.OUTSIDE_WINDOW, accepted);
  }
  if (code === 551 || subcode === 1545041 || subcode === 2018108) {
    return make(ERROR_KINDS.PERSON_UNAVAILABLE, accepted);
  }
  if (subcode === 2018001) {
    return make(ERROR_KINDS.RECIPIENT_NOT_FOUND, accepted);
  }
  if (APP_IN_DEVELOPMENT_SUBCODES.has(subcode)) {
    return make(ERROR_KINDS.APP_IN_DEVELOPMENT, accepted);
  }
  if (RATE_LIMIT_CODES.has(code) || status === 429) {
    return make(ERROR_KINDS.RATE_LIMITED);
  }
  if (code === 368) {
    return make(ERROR_KINDS.PAGE_BLOCKED);
  }
  // A subcode names a case about one thread or person (handover…), not the token.
  if ((code === 10 || (code >= 200 && code <= 299)) && subcode === undefined) {
    return make(ERROR_KINDS.PERMISSION_MISSING, { detail: text.slice(0, 80) || label });
  }
  if (code === 100 && /node type \(User\)/i.test(text)) {
    return make(ERROR_KINDS.NOT_PAGE_TOKEN);
  }
  if (code === 100 && /attachment|url|file|image/i.test(text)) {
    return make(ERROR_KINDS.IMAGE_REFUSED, { ...accepted, detail: text.slice(0, 80) });
  }
  if (TEMPORARY_CODES.has(code) || status >= 500 || status === 0) {
    return make(ERROR_KINDS.UNAVAILABLE);
  }
  return make(ERROR_KINDS.REFUSED, { ...accepted, detail: text.slice(0, 80) || label });
}

export class GraphClient {
  /**
   * @param {object} options
   * @param {string} options.token the page access token
   * @param {string} [options.pageId] the page id, or '' for `me` (the page of the token)
   * @param {typeof httpRequest} [options.request]
   */
  constructor({ token, pageId = '', request = httpRequest }) {
    this.token = token;
    this.node = pageId || 'me';
    this.request = request;
  }

  async call(method, path, { body, contentType, timeoutMs = 10_000 } = {}) {
    let response;
    try {
      response = await this.request(`${API_ROOT}/${path}`, {
        method,
        body,
        headers: {
          authorization: `Bearer ${this.token}`,
          ...(contentType ? { 'content-type': contentType } : {}),
        },
        timeoutMs,
      });
    } catch (err) {
      // Never more than the code: a network error may quote the request.
      const reason = err?.code ?? err?.name ?? 'Error';
      // Before the body left, the message surely did not go; after, maybe.
      throw method === 'GET' || err?.sent === false
        ? new GraphError(ERROR_KINDS.UNREACHABLE, `Meta unreachable (${reason})`)
        : new GraphError(ERROR_KINDS.UNCERTAIN, `No answer from Meta (${reason})`);
    }
    if (response.status < 200 || response.status >= 300) {
      throw graphError(response);
    }
    const data = parseJson(response.body);
    if (!data || typeof data !== 'object') {
      throw new GraphError(ERROR_KINDS.UNAVAILABLE, `Unexpected answer of ${method} ${path}`);
    }
    return data;
  }

  /**
   * Who the token speaks for (`me`, whatever the configured page id: the
   * caller compares them). A user token has no `category`: the Graph API
   * refuses the field, and the error says so.
   * @returns {Promise<{ id: string, name: string }>}
   */
  async page({ timeoutMs } = {}) {
    const data = await this.call('GET', 'me?fields=id,name,category', { timeoutMs });
    if (typeof data.id !== 'string') {
      throw new GraphError(ERROR_KINDS.UNAVAILABLE, 'Unexpected answer of GET page');
    }
    return { id: data.id, name: typeof data.name === 'string' ? data.name : data.id };
  }

  /**
   * The latest Messenger conversations of the page: the people in them (not
   * the page) and when each was last active.
   * @returns {Promise<Array<{ id: string, name: string, updatedTime: string|null }>>}
   */
  async conversations({ pageId, limit = 25, timeoutMs } = {}) {
    const data = await this.call(
      'GET',
      `${this.node}/conversations?platform=messenger&fields=participants,updated_time&limit=${limit}`,
      { timeoutMs },
    );
    const people = [];
    for (const conversation of Array.isArray(data.data) ? data.data : []) {
      const participants = Array.isArray(conversation?.participants?.data)
        ? conversation.participants.data
        : [];
      for (const person of participants) {
        if (typeof person?.id !== 'string' || person.id === pageId) {
          continue;
        }
        if (!people.some((known) => known.id === person.id)) {
          people.push({
            id: person.id,
            name: typeof person.name === 'string' ? person.name : person.id,
            updatedTime:
              typeof conversation.updated_time === 'string' ? conversation.updated_time : null,
          });
        }
      }
    }
    return people;
  }

  /**
   * Sends one message (text or image by URL).
   * @param {object} payload the JSON body of the Send API
   * @returns {Promise<string>} the message id
   */
  async send(payload, { timeoutMs } = {}) {
    const data = await this.call('POST', `${this.node}/messages`, {
      body: JSON.stringify(payload),
      contentType: 'application/json; charset=utf-8',
      timeoutMs,
    });
    return typeof data.message_id === 'string' ? data.message_id : '';
  }

  /**
   * Sends an image file (a Gladys camera image) as an attachment upload.
   * @param {object} payload the Send API fields: recipient, messaging_type, tag?
   * @param {{ buffer: Buffer, contentType: string, extension: string }} image
   * @returns {Promise<string>} the message id
   */
  async sendImageFile(payload, image, { timeoutMs } = {}) {
    const fields = {};
    for (const [key, value] of Object.entries(payload)) {
      fields[key] = typeof value === 'string' ? value : JSON.stringify(value);
    }
    fields.message = JSON.stringify({
      attachment: { type: 'image', payload: { is_reusable: false } },
    });
    const { body, contentType } = multipart(fields, {
      name: 'filedata',
      filename: `gladys.${image.extension}`,
      contentType: image.contentType,
      buffer: image.buffer,
    });
    const data = await this.call('POST', `${this.node}/messages`, {
      body,
      contentType,
      timeoutMs,
    });
    return typeof data.message_id === 'string' ? data.message_id : '';
  }
}
