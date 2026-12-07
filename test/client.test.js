// -----------------------------------------------------------------------------
// The Graph client alone: every documented error code lands on the right
// kind, the answer observed on the real API included; the multipart upload
// is well formed.
// -----------------------------------------------------------------------------

import test from 'node:test';
import assert from 'node:assert/strict';
import { GRAPH_VERSION, GraphClient, graphError } from '../src/graph/client.js';
import { ACCOUNT_KINDS, ERROR_KINDS } from '../src/graph/errors.js';
import { multipart } from '../src/graph/http.js';
import {
  OBSERVED,
  PAGE,
  PAGE_TOKEN,
  createFakeGraph,
  graphError as answer,
} from './helpers/fakeGraph.js';

test('the observed answers of the real API (07/12/2026): code 190, HTTP 401', () => {
  for (const observed of [OBSERVED.sendInvalidToken, OBSERVED.meInvalidToken]) {
    const error = graphError(observed);
    assert.equal(error.kind, ERROR_KINDS.TOKEN_REFUSED);
    assert.equal(error.code, 190);
    assert.equal(error.detail, 'Invalid OAuth access token - Cannot parse access token');
    assert.ok(ACCOUNT_KINDS.has(error.kind));
  }
});

test('the documented codes of the Messenger Platform', () => {
  const cases = [
    [400, 10, 2018278, 'outside window', ERROR_KINDS.OUTSIDE_WINDOW, true],
    [
      400,
      551,
      1545041,
      "This person isn't available right now.",
      ERROR_KINDS.PERSON_UNAVAILABLE,
      true,
    ],
    [400, 200, 1545041, 'Message Not Sent', ERROR_KINDS.PERSON_UNAVAILABLE, true],
    [400, 10, 2018108, 'not receiving messages', ERROR_KINDS.PERSON_UNAVAILABLE, true],
    [400, 100, 2018001, '(#100) No matching user found', ERROR_KINDS.RECIPIENT_NOT_FOUND, true],
    [400, 200, 2018028, 'not admins, developers or testers', ERROR_KINDS.APP_IN_DEVELOPMENT, true],
    [400, 613, undefined, 'rate limit', ERROR_KINDS.RATE_LIMITED, false],
    [400, 4, undefined, 'Application request limit reached', ERROR_KINDS.RATE_LIMITED, false],
    [400, 32, undefined, 'Page request limit reached', ERROR_KINDS.RATE_LIMITED, false],
    [400, 80006, undefined, 'too many messages', ERROR_KINDS.RATE_LIMITED, false],
    [429, undefined, undefined, '', ERROR_KINDS.RATE_LIMITED, false],
    [
      403,
      10,
      undefined,
      'Requires pages_messaging permission',
      ERROR_KINDS.PERMISSION_MISSING,
      false,
    ],
    [
      403,
      230,
      undefined,
      'Requires pages_messaging permission',
      ERROR_KINDS.PERMISSION_MISSING,
      false,
    ],
    [400, 368, undefined, 'deemed abusive', ERROR_KINDS.PAGE_BLOCKED, false],
    [
      400,
      100,
      undefined,
      '(#100) Tried accessing nonexisting field (category) on node type (User)',
      ERROR_KINDS.NOT_PAGE_TOKEN,
      false,
    ],
    [400, 100, 2018047, '(#100) Upload attachment failure.', ERROR_KINDS.IMAGE_REFUSED, true],
    [400, 100, undefined, '(#100) Param recipient must be non-empty', ERROR_KINDS.REFUSED, true],
    [500, 1200, undefined, 'Temporary send message failure', ERROR_KINDS.UNAVAILABLE, false],
    [503, undefined, undefined, '', ERROR_KINDS.UNAVAILABLE, false],
    [401, 102, undefined, 'Session key invalid', ERROR_KINDS.TOKEN_REFUSED, false],
  ];
  for (const [status, code, subcode, message, kind, accepted] of cases) {
    const error = graphError(answer(status, code, message, subcode));
    assert.equal(error.kind, kind, `${status} #${code}/${subcode}`);
    assert.equal(error.tokenAccepted, accepted, `${status} #${code}/${subcode}`);
  }
  // Not JSON at all: a proxy page.
  assert.equal(graphError({ status: 502, body: '<html>' }).kind, ERROR_KINDS.UNAVAILABLE);
});

test('the client calls the pinned version, `me` or the configured page', async () => {
  const graph = createFakeGraph();
  const me = new GraphClient({ token: PAGE_TOKEN, request: graph.request });
  assert.deepEqual(await me.page(), { id: PAGE.id, name: PAGE.name });
  const byId = new GraphClient({ token: PAGE_TOKEN, pageId: PAGE.id, request: graph.request });
  await byId.conversations({ pageId: PAGE.id });
  assert.equal(GRAPH_VERSION, 'v24.0');
  assert.equal(graph.calls[0].url, 'https://graph.facebook.com/v24.0/me?fields=id,name,category');
  assert.match(
    graph.calls[1].url,
    new RegExp(`/v24\\.0/${PAGE.id}/conversations\\?platform=messenger&`),
  );
});

test('the conversations list the people, never the page, once each', async () => {
  const graph = createFakeGraph({ now: () => Date.parse('2026-12-07T10:00:00Z') });
  const client = new GraphClient({ token: PAGE_TOKEN, request: graph.request });
  const people = await client.conversations({ pageId: PAGE.id });
  assert.deepEqual(
    people.map((person) => [person.name, person.updatedTime]),
    [
      ['Alice Martin', '2026-12-07T09:00:00+0000'],
      ['Bob Durand', '2026-12-06T04:00:00+0000'],
    ],
  );
});

test('network failures: unreachable before the body left, uncertain after; a GET is never uncertain', async () => {
  const graph = createFakeGraph();
  const client = new GraphClient({ token: PAGE_TOKEN, request: graph.request });
  graph.queue.push({ error: 'getaddrinfo ENOTFOUND', code: 'ENOTFOUND', sent: false });
  await assert.rejects(client.send({}), { kind: ERROR_KINDS.UNREACHABLE });
  graph.queue.push({ error: 'socket hang up', sent: true });
  await assert.rejects(client.send({}), { kind: ERROR_KINDS.UNCERTAIN });
  graph.queue.push({ error: 'socket hang up', sent: true });
  await assert.rejects(client.page(), { kind: ERROR_KINDS.UNREACHABLE });
  graph.queue.push({ status: 200, headers: {}, body: 'not json' });
  await assert.rejects(client.page(), { kind: ERROR_KINDS.UNAVAILABLE });
});

test('the multipart body carries the fields and the file, bytes untouched', () => {
  const file = Buffer.from([0, 255, 13, 10, 45, 45]);
  const { body, contentType } = multipart(
    { recipient: '{"id":"1"}' },
    { name: 'filedata', filename: 'gladys.png', contentType: 'image/png', buffer: file },
  );
  const boundary = /boundary=(.+)$/.exec(contentType)[1];
  const text = body.toString('latin1');
  assert.ok(text.startsWith(`--${boundary}\r\nContent-Disposition: form-data; name="recipient"`));
  assert.ok(text.endsWith(`\r\n--${boundary}--\r\n`));
  assert.ok(body.includes(file));
  assert.match(text, /name="filedata"; filename="gladys.png"\r\nContent-Type: image\/png/);
});
