// -----------------------------------------------------------------------------
// Scene action / Gladys message → the parts sent with the Send API. Pure
// functions, no I/O.
//
// - Messenger takes 2000 characters of text per message. A scene text over it
//   is refused (cut, it could say the opposite); a Gladys message is cut with
//   an ellipsis, so the user still gets it.
// - An image by URL is a second message: Meta downloads it from its own
//   servers, so the address must be public.
// - `messaging_type: UPDATE`: a message of the page, inside the 24-hour window
//   that opens each time the person writes to the page. No message tag: Meta
//   retired CONFIRMED_EVENT_UPDATE, ACCOUNT_UPDATE and POST_PURCHASE_UPDATE in
//   2026 (replaced by paid "utility message" templates), and HUMAN_AGENT is
//   for humans. Outside the window nothing goes.
// - A Gladys message is Markdown: it is turned into plain text. Its camera
//   image (base64) is uploaded as an attachment after the text.
// -----------------------------------------------------------------------------

import { psidLabel, resolveRecipient } from './config.js';
import { ERROR_KINDS, GraphError } from './graph/errors.js';

export const MAX_TEXT_LENGTH = 2000;
const IMAGE_URL = /^https?:\/\/[^\s/]+\S*$/i;

const asText = (value) =>
  typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '';

/** Markdown of the Gladys brain → plain text Messenger shows. */
export function plainText(markdown) {
  return asText(markdown)
    .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    .replace(/```[a-z]*\n?/gi, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/(^|[\s(])[*_]([^*_\n]+)[*_](?=[\s).,!?:;]|$)/g, '$1$2')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/^(\s*)[*+-]\s+/gm, '$1• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** A text cut to the Messenger limit, an ellipsis included (characters, not UTF-16 units). */
export function fitText(text, max = MAX_TEXT_LENGTH) {
  const characters = Array.from(text);
  return characters.length <= max ? text : `${characters.slice(0, max - 1).join('')}…`;
}

/**
 * A Gladys file: `data:image/jpeg;base64,…` or `image/jpeg;base64,…`.
 * @returns {{ buffer: Buffer, contentType: string, extension: string }|null}
 */
export function parseImage(file) {
  if (typeof file !== 'string') {
    return null;
  }
  const match = file.match(/^(?:data:)?(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) {
    return null;
  }
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0) {
    return null;
  }
  // Gladys writes image/jpg: the registered type is image/jpeg.
  const contentType =
    match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const extension = contentType.split('/')[1].replace('jpeg', 'jpg').replace(/\+.*$/, '');
  return { buffer, contentType, extension };
}

/** The Send API fields that are not the message: who, and under which rule. */
export function envelope(psid) {
  return { recipient: { id: psid }, messaging_type: 'UPDATE' };
}

function recipientOf(value, config, { namesOnly = false } = {}) {
  const found = resolveRecipient(value, config.recipients);
  // "My account" is filled in by any user: only the names the admin listed,
  // never a raw PSID (it would let a user make the page write to anyone).
  const named = (entry) => entry.name.toLowerCase() === asText(value).toLowerCase();
  const recipient = namesOnly && found && !config.recipients.some(named) ? null : found;
  if (!recipient) {
    const text = asText(value);
    throw new GraphError(ERROR_KINDS.UNKNOWN_RECIPIENT, 'Recipient not in the list', {
      detail: (/^\d+$/.test(text) ? psidLabel(text) : text.slice(0, 40)) || '?',
    });
  }
  return recipient;
}

/**
 * The parts of the "Send a Messenger message" scene action.
 * @param {Record<string, unknown>} fields the resolved scene action fields
 * @param {ReturnType<import('./config.js').normalizeConfig>} config
 * @returns {{ recipient: { name: string, psid: string }, parts: object[] }}
 */
export function fromSceneAction(fields, config) {
  const recipient = recipientOf(fields?.recipient, config);
  const text = asText(fields?.text);
  const image = asText(fields?.image);
  if (image && !IMAGE_URL.test(image)) {
    throw new GraphError(ERROR_KINDS.INVALID_IMAGE, 'Image is not an address');
  }
  if (!text && !image) {
    throw new GraphError(ERROR_KINDS.EMPTY_MESSAGE, 'Empty message');
  }
  if (Array.from(text).length > MAX_TEXT_LENGTH) {
    throw new GraphError(ERROR_KINDS.TOO_LONG, 'Text over 2000 characters');
  }
  const base = envelope(recipient.psid);
  const parts = [];
  if (text) {
    parts.push({ ...base, message: { text } });
  }
  if (image) {
    parts.push({
      ...base,
      message: { attachment: { type: 'image', payload: { url: image, is_reusable: false } } },
    });
  }
  return { recipient, parts };
}

/**
 * The parts of a Gladys message to one user (onSendMessage): the text, and
 * the camera image to upload after it.
 * @param {{ text?: unknown, file?: unknown }} gladysMessage
 * @param {ReturnType<import('./config.js').normalizeContact>} contact
 * @param {ReturnType<import('./config.js').normalizeConfig>} config
 * @returns {{ recipient: { name: string, psid: string }, parts: object[], image: object|null }}
 */
export function fromGladysMessage(gladysMessage, contact, config) {
  const recipient = recipientOf(contact.recipient, config, { namesOnly: true });
  const { text, file } = gladysMessage ?? {};
  const body = fitText(plainText(text));
  const image = parseImage(file);
  if (body === '' && !image) {
    throw new GraphError(ERROR_KINDS.EMPTY_MESSAGE, 'Empty message');
  }
  const base = envelope(recipient.psid);
  return {
    recipient,
    parts: body ? [{ ...base, message: { text: body } }] : [],
    image: image ? { envelope: base, image } : null,
  };
}
