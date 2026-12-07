// -----------------------------------------------------------------------------
// An in-memory Graph API of Meta: GET /me, GET /{page}/conversations and the
// Send API (POST /{page}/messages, JSON or multipart upload), answering as the
// Messenger Platform documentation says, with the answers observed on
// 07/12/2026 where a real request could be made without a page
// (test/fixtures/graph/: an invalid token, HTTP 401 code 190).
//
// Rules applied, from https://developers.facebook.com/docs/messenger-platform:
// - the page token goes in `Authorization: Bearer` (or `access_token`);
// - `/me` with a page token is the page; a user token has no `category`;
// - a PSID unknown to the page: 100 / 2018001 "No matching user found";
// - messaging_type UPDATE or RESPONSE more than 24 h after the person last
//   wrote: 10 / 2018278 "sent outside of allowed window";
// - MESSAGE_TAG needs one of the allowed tags;
// - a person who blocked the page: 551 / 1545041;
// - text: 2000 characters at most;
// - an image URL Meta cannot download: 100 / 2018047 "Upload attachment failure".
//
// Every id, name and token here is invented.
// -----------------------------------------------------------------------------

import { readFileSync } from 'node:fs';

const fixture = (name) =>
  JSON.parse(readFileSync(new URL(`../fixtures/graph/${name}.json`, import.meta.url), 'utf8'));

export const OBSERVED = {
  sendInvalidToken: fixture('send-401-invalid-token'),
  meInvalidToken: fixture('me-401-invalid-token'),
};

export const PAGE = { id: '100000000000001', name: 'Maison Test', category: 'Home' };
export const OTHER_PAGE = { id: '100000000000009', name: 'Autre Page', category: 'Home' };
export const PAGE_TOKEN = `EAAG${'p'.repeat(180)}ZD`;
export const OTHER_PAGE_TOKEN = `EAAG${'o'.repeat(180)}ZD`;
export const USER_TOKEN = `EAAG${'u'.repeat(180)}ZD`;
export const PSIDS = {
  alice: '2000000000000001',
  bob: '2000000000000002',
  carol: '2000000000000003',
};

const HOUR = 60 * 60 * 1000;

const json = (status, body, headers = {}) => ({
  status,
  headers: { 'content-type': 'application/json; charset=UTF-8', ...headers },
  body: JSON.stringify(body),
});

/** The Graph error format. */
export function graphError(status, code, message, subcode) {
  return json(status, {
    error: {
      message,
      type: 'OAuthException',
      code,
      ...(subcode ? { error_subcode: subcode } : {}),
      fbtrace_id: 'AbCdEfGhIjKlMnOpQrStUvW',
    },
  });
}

export const ANSWERS = {
  rateLimit: () => graphError(400, 613, '(#613) Calls to this api have exceeded the rate limit.'),
  appLimit: () => graphError(400, 4, '(#4) Application request limit reached'),
  temporary: () =>
    graphError(500, 1200, '(#1200) Temporary send message failure. Please try again later'),
  permission: () =>
    graphError(
      403,
      10,
      '(#10) Requires pages_messaging permission to manage the object',
      undefined,
    ),
  blocked: () =>
    graphError(400, 368, 'The action attempted has been deemed abusive or is otherwise disallowed'),
  development: () =>
    graphError(
      400,
      200,
      '(#200) Cannot message users who are not admins, developers or testers of the app until pages_messaging permission is reviewed and the app is live.',
      2018028,
    ),
};

/** The text fields of a multipart body (the file part is kept as its size). */
function parseMultipart(body, contentType) {
  const boundary = /boundary=(\S+)/.exec(contentType)?.[1];
  const text = body.toString('latin1');
  const fields = {};
  for (const chunk of text.split(`--${boundary}`)) {
    const name = /name="([^"]+)"/.exec(chunk)?.[1];
    if (!name) {
      continue;
    }
    const start = chunk.indexOf('\r\n\r\n') + 4;
    const value = chunk.slice(start, chunk.length - 2);
    fields[name] = /filename=/.test(chunk)
      ? { size: value.length, type: /Content-Type: (\S+)/.exec(chunk)?.[1] }
      : Buffer.from(value, 'latin1').toString('utf8');
  }
  return fields;
}

/**
 * @param {object} [options]
 * @param {() => number} [options.now] milliseconds, the clock of the test
 */
export function createFakeGraph({ now = () => Date.now() } = {}) {
  const fake = {
    calls: [],
    /** Next answers forced by a test: a response, or { error, code, sent } for a network failure. */
    queue: [],
    sent: [],
    /** When each person last wrote to the page (ms); absent: never. */
    lastWrote: {
      [PSIDS.alice]: now() - HOUR,
      [PSIDS.bob]: now() - 30 * HOUR,
    },
    names: { [PSIDS.alice]: 'Alice Martin', [PSIDS.bob]: 'Bob Durand' },
    blocked: new Set(),

    async request(url, { method = 'GET', body, headers = {}, timeoutMs } = {}) {
      fake.calls.push({ url, method, body, headers, timeoutMs });
      const forced = fake.queue.shift();
      if (forced?.error) {
        const error = new Error(forced.error);
        error.code = forced.code ?? 'ECONNRESET';
        error.sent = forced.sent;
        throw error;
      }
      if (forced) {
        return forced;
      }
      return fake.answer(new URL(url), method, body, headers);
    },

    answer(url, method, body, headers) {
      const [version, node, edge] = url.pathname.split('/').filter(Boolean);
      if (version !== 'v24.0' || url.host !== 'graph.facebook.com') {
        return graphError(400, 2500, `Unknown path components: ${url.pathname}`);
      }
      const token = /^Bearer (.+)$/.exec(headers.authorization ?? '')?.[1];
      if (!token) {
        return graphError(400, 2500, 'An active access token must be used.');
      }
      const ownPage = { [PAGE_TOKEN]: PAGE, [OTHER_PAGE_TOKEN]: OTHER_PAGE }[token];
      if (!ownPage && token !== USER_TOKEN) {
        const { status, headers: observed, body: text } = OBSERVED.sendInvalidToken;
        return { status, headers: observed, body: text };
      }
      if (method === 'GET' && !edge) {
        const fields = (url.searchParams.get('fields') ?? 'id,name').split(',');
        if (!ownPage) {
          if (fields.includes('category')) {
            return graphError(
              400,
              100,
              '(#100) Tried accessing nonexisting field (category) on node type (User)',
            );
          }
          return json(200, { id: '3000000000000001', name: 'Some User' });
        }
        return json(200, Object.fromEntries(fields.map((field) => [field, ownPage[field]])));
      }
      if (node !== 'me' && node !== ownPage?.id) {
        return graphError(
          400,
          100,
          `(#100) Unsupported ${method.toLowerCase()} request. Object with ID '${node}' does not exist, cannot be loaded due to missing permissions, or does not support this operation.`,
          33,
        );
      }
      if (method === 'GET' && edge === 'conversations') {
        return fake.conversations(ownPage);
      }
      if (method === 'POST' && edge === 'messages') {
        const contentType = headers['content-type'] ?? '';
        let payload;
        if (contentType.startsWith('multipart/form-data')) {
          const fields = parseMultipart(body, contentType);
          payload = {
            recipient: JSON.parse(fields.recipient ?? '{}'),
            messaging_type: fields.messaging_type,
            tag: fields.tag,
            message: JSON.parse(fields.message ?? '{}'),
            filedata: fields.filedata,
          };
        } else {
          payload = JSON.parse(body.toString());
        }
        return fake.send(payload);
      }
      return graphError(400, 100, '(#100) Unsupported request');
    },

    conversations(page) {
      const data = Object.entries(fake.lastWrote)
        .sort(([, a], [, b]) => b - a)
        .map(([psid, time], index) => ({
          id: `t_${9000 + index}`,
          updated_time: new Date(time).toISOString().replace('.000Z', '+0000'),
          participants: {
            data: [
              { name: fake.names[psid] ?? 'Someone', email: `${psid}@facebook.com`, id: psid },
              { name: page.name, email: `${page.id}@facebook.com`, id: page.id },
            ],
          },
        }));
      return json(200, { data, paging: { cursors: { before: 'QVFI', after: 'QVFI' } } });
    },

    send(payload) {
      const psid = payload?.recipient?.id;
      if (!psid || !(psid in fake.lastWrote)) {
        return graphError(400, 100, '(#100) No matching user found', 2018001);
      }
      if (fake.blocked.has(psid)) {
        return graphError(400, 551, "This person isn't available right now.", 1545041);
      }
      const type = payload.messaging_type;
      if (type === 'MESSAGE_TAG') {
        if (
          !['CONFIRMED_EVENT_UPDATE', 'POST_PURCHASE_UPDATE', 'ACCOUNT_UPDATE'].includes(
            payload.tag,
          )
        ) {
          return graphError(400, 100, '(#100) Param tag must be one of {…}');
        }
      } else if (type === 'UPDATE' || type === 'RESPONSE') {
        if (now() - fake.lastWrote[psid] > 24 * HOUR) {
          return graphError(
            400,
            10,
            '(#10) This message is sent outside of allowed window. Learn more about the new policy here: https://developers.facebook.com/docs/messenger-platform/policy-overview',
            2018278,
          );
        }
      } else {
        return graphError(400, 100, '(#100) Param messaging_type must be one of {…}');
      }
      const message = payload.message ?? {};
      if (typeof message.text === 'string') {
        if (Array.from(message.text).length > 2000) {
          return graphError(
            400,
            100,
            '(#100) Length of param message[text] must be less than or equal to 2000',
          );
        }
      } else if (message.attachment?.type === 'image') {
        const url = message.attachment.payload?.url;
        if (!url && !payload.filedata) {
          return graphError(400, 100, '(#100) Upload attachment failure.', 2018047);
        }
        if (url && /unreachable/.test(url)) {
          return graphError(400, 100, '(#100) Upload attachment failure.', 2018047);
        }
      } else {
        return graphError(400, 100, '(#100) Must send either message or sender action');
      }
      fake.sent.push(payload);
      return json(200, { recipient_id: psid, message_id: `m_${fake.sent.length}` });
    },
  };
  return fake;
}

/** A store in memory, in place of /data. */
export function createMemoryStore(initial = {}) {
  const store = {
    data: structuredClone(initial),
    saves: 0,
    async load() {
      return structuredClone(store.data);
    },
    async save(data) {
      store.saves += 1;
      store.data = structuredClone(data);
    },
    async flush() {},
  };
  return store;
}
