// -----------------------------------------------------------------------------
// Scene fields and Gladys messages → the parts of the Send API.
// -----------------------------------------------------------------------------

import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, normalizeContact } from '../src/config.js';
import { ERROR_KINDS } from '../src/graph/errors.js';
import {
  MAX_TEXT_LENGTH,
  fitText,
  fromGladysMessage,
  fromSceneAction,
  parseImage,
  plainText,
} from '../src/message.js';
import { PSIDS } from './helpers/fakeGraph.js';

const config = normalizeConfig({ page_token: 'x', recipients: `Alice = ${PSIDS.alice}` });

test('Markdown of the brain becomes plain text', () => {
  assert.equal(
    plainText('# Title\n**Bold** and _it_ [link](https://x.y) `code`\n- one\n> quote'),
    'Title\nBold and it link (https://x.y) code\n• one\nquote',
  );
});

test('a text over the limit is cut with an ellipsis, by characters', () => {
  assert.equal(fitText('abc'), 'abc');
  const cut = fitText('😀'.repeat(MAX_TEXT_LENGTH + 5));
  assert.equal(Array.from(cut).length, MAX_TEXT_LENGTH);
  assert.ok(cut.endsWith('…'));
});

test('a Gladys image: data URI or bare, image/jpg read as image/jpeg', () => {
  const data = Buffer.from('xyz').toString('base64');
  assert.deepEqual(parseImage(`data:image/png;base64,${data}`), {
    buffer: Buffer.from('xyz'),
    contentType: 'image/png',
    extension: 'png',
  });
  assert.equal(parseImage(`image/jpg;base64,${data}`).contentType, 'image/jpeg');
  assert.equal(parseImage('not an image'), null);
  assert.equal(parseImage(null), null);
});

test('the scene action: text and image, never a tag; refused locally when wrong', () => {
  const { recipient, parts } = fromSceneAction(
    { recipient: 'ALICE', text: ' Hi ', image: 'http://example.com/a.gif', tag: 'ACCOUNT_UPDATE' },
    config,
  );
  assert.deepEqual(recipient, { name: 'Alice', psid: PSIDS.alice });
  assert.deepEqual(parts[0], {
    recipient: { id: PSIDS.alice },
    messaging_type: 'UPDATE',
    message: { text: 'Hi' },
  });
  assert.equal(parts[1].message.attachment.payload.url, 'http://example.com/a.gif');
  // A raw PSID is fine in a scene (the admin writes it).
  assert.equal(
    fromSceneAction({ recipient: PSIDS.bob, text: 'x' }, config).recipient.psid,
    PSIDS.bob,
  );
  for (const [fields, kind] of [
    [{ recipient: 'Nobody', text: 'x' }, ERROR_KINDS.UNKNOWN_RECIPIENT],
    [{ recipient: '', text: 'x' }, ERROR_KINDS.UNKNOWN_RECIPIENT],
    [{ recipient: 'Alice', text: '  ' }, ERROR_KINDS.EMPTY_MESSAGE],
    [{ recipient: 'Alice', image: 'ftp://x/y' }, ERROR_KINDS.INVALID_IMAGE],
    [{ recipient: 'Alice', text: 'a'.repeat(MAX_TEXT_LENGTH + 1) }, ERROR_KINDS.TOO_LONG],
  ]) {
    assert.throws(() => fromSceneAction(fields, config), { kind });
  }
});

test('a Gladys message: text in plain words, the image apart, nothing empty', () => {
  const contact = normalizeContact({ recipient: ' alice ' });
  const built = fromGladysMessage(
    { text: '**Door** open', file: `image/png;base64,${Buffer.from('x').toString('base64')}` },
    contact,
    config,
  );
  assert.deepEqual(built.parts, [
    { recipient: { id: PSIDS.alice }, messaging_type: 'UPDATE', message: { text: 'Door open' } },
  ]);
  assert.deepEqual(built.image.envelope, {
    recipient: { id: PSIDS.alice },
    messaging_type: 'UPDATE',
  });
  const imageOnly = fromGladysMessage(
    { text: '', file: `image/png;base64,${Buffer.from('x').toString('base64')}` },
    contact,
    config,
  );
  assert.deepEqual(imageOnly.parts, []);
  assert.throws(() => fromGladysMessage({ text: ' ' }, contact, config), {
    kind: ERROR_KINDS.EMPTY_MESSAGE,
  });
  // "My account": the names of the list only, never a raw PSID.
  assert.throws(() => fromGladysMessage({ text: 'x' }, { recipient: PSIDS.alice }, config), {
    kind: ERROR_KINDS.UNKNOWN_RECIPIENT,
  });
});

test('the recipient list: names without case, PSIDs only, 20 at most, errors named', () => {
  const parsed = normalizeConfig({
    recipients: `Alice = ${PSIDS.alice}\nbob=${PSIDS.bob}; ALICE = ${PSIDS.carol}; Eve = abc; Typo`,
  });
  assert.deepEqual(
    parsed.recipients.map((entry) => entry.name),
    ['Alice', 'bob'],
  );
  assert.deepEqual(parsed.recipient_errors, ['ALICE', 'Eve', 'Typo']);
  const many = Array.from({ length: 22 }, (_, i) => `P${i} = ${100000 + i}`).join(';');
  assert.equal(normalizeConfig({ recipients: many }).recipients.length, 20);
});

test('the configuration: defaults, cap bounds, language', () => {
  const empty = normalizeConfig(undefined);
  assert.equal(empty.daily_limit, 100);
  assert.equal(empty.language, 'fr');
  assert.equal(normalizeConfig({ daily_limit: 0 }).daily_limit, 100);
  assert.equal(normalizeConfig({ daily_limit: 99999 }).daily_limit, 10000);
  assert.equal(normalizeConfig({ daily_limit: '7' }).daily_limit, 7);
  assert.equal(normalizeConfig({ language: 'it' }).language, 'fr');
  assert.equal(normalizeConfig({ page_id: ' 123456 ' }).page_id_valid, true);
  assert.equal(normalizeConfig({ page_id: 'me' }).page_id_valid, false);
});
