// -----------------------------------------------------------------------------
// The integration end to end: the fake Gladys of the SDK, the fake Graph API,
// a clock the test moves.
// -----------------------------------------------------------------------------

import test from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { ACTION_KEY, FAILURE_EVENT_INTERVAL_MS, SCENE_ACTION_KEY, TRIGGERS } from '../src/app.js';
import { CHECK_ACTION, WIDGET_KEY } from '../src/widgets.js';
import {
  ANSWERS,
  OTHER_PAGE,
  OTHER_PAGE_TOKEN,
  PAGE,
  PSIDS,
  USER_TOKEN,
} from './helpers/fakeGraph.js';
import { BASE_CONFIG, createWorld } from './helpers/world.js';

async function world(t, options) {
  const w = await createWorld(options);
  t.after(() => w.app.stop());
  return w;
}

const HOUR = 60 * 60 * 1000;
const send = (w, fields) => w.fake.sceneAction(SCENE_ACTION_KEY, fields);
const posts = (w) => w.graph.calls.filter((call) => call.method === 'POST');
const widget = async (w, settings = {}, language = 'en') => {
  const ack = await w.fake.widgetGet(WIDGET_KEY, { settings, language });
  assert.equal(ack.success, true);
  validateWidgetContent(ack.data.content);
  return ack.data.content;
};
const rows = (content) =>
  Object.fromEntries(content.components[0].items.map((item) => [item.label, item.value]));
const failures = (w) => w.fake.sceneEvents.filter((entry) => entry.key === TRIGGERS.FAILED);

test('a good page token: checked at start, the status is green, the widget names the page', async (t) => {
  const w = await world(t);
  assert.equal(w.graph.calls.length, 1);
  assert.match(w.graph.calls[0].url, /\/v24\.0\/me\?fields=id,name,category$/);
  assert.equal(w.fake.connectionStatus.connected, true);
  assert.equal(rows(await widget(w)).Messenger, PAGE.name);
});

test('the token travels in the Authorization header, never in the URL', async (t) => {
  const w = await world(t);
  await send(w, { recipient: 'Alice', text: 'x' });
  for (const call of w.graph.calls) {
    assert.ok(!call.url.includes(BASE_CONFIG.page_token));
    assert.equal(call.headers.authorization, `Bearer ${BASE_CONFIG.page_token}`);
  }
});

test('a bad token (190, the answer observed on the real API): red, in four languages', async (t) => {
  const w = await world(t, { config: { ...BASE_CONFIG, page_token: 'EAAinvalid' } });
  const status = w.fake.connectionStatus;
  assert.equal(status.connected, false);
  assert.match(status.message.fr, /^Meta refuse le jeton de page \(Invalid OAuth access token/);
  assert.ok(status.message.en && status.message.de && status.message.es);
  assert.equal(rows(await widget(w)).Messenger, 'Token refused');
  const ack = await send(w, { recipient: 'Alice', text: 'x' });
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /^Non envoyé : Meta refuse le jeton de page/);
  assert.equal(failures(w)[0].data.reason, 'token');
  await w.fake.configUpdated(BASE_CONFIG);
  assert.equal(w.fake.connectionStatus.connected, true);
});

test('a user token, or the token of another page than the configured ID: red, explained', async (t) => {
  const w = await world(t, { config: { ...BASE_CONFIG, page_token: USER_TOKEN } });
  assert.match(w.fake.connectionStatus.message.en, /this token is a user token/);
  await w.fake.configUpdated({ ...BASE_CONFIG, page_token: OTHER_PAGE_TOKEN, page_id: PAGE.id });
  assert.equal(w.fake.connectionStatus.connected, false);
  assert.equal(
    w.fake.connectionStatus.message.en,
    `the token belongs to the page ${OTHER_PAGE.name}, not to the page ID of the configuration`,
  );
  await w.fake.configUpdated({ ...BASE_CONFIG, page_id: PAGE.id });
  assert.equal(w.fake.connectionStatus.connected, true);
  await send(w, { recipient: 'Alice', text: 'x' });
  assert.match(posts(w)[0].url, new RegExp(`/v24\\.0/${PAGE.id}/messages$`));
});

test('no or bad configuration: said in the status, nothing sent', async (t) => {
  const w = await world(t, { config: {} });
  assert.equal(w.fake.connectionStatus.connected, false);
  assert.match(w.fake.connectionStatus.message.en, /no page access token/);
  assert.equal(rows(await widget(w)).Messenger, 'Not configured');
  await w.fake.configUpdated({ ...BASE_CONFIG, page_id: 'my-page' });
  assert.match(w.fake.connectionStatus.message.de, /Seiten-ID muss die Nummer/);
  await w.fake.configUpdated({ ...BASE_CONFIG, page_token: 'EAA abc' });
  assert.match(w.fake.connectionStatus.message.en, /invalid characters/);
  const ack = await send(w, { recipient: 'Alice', text: 'x' });
  assert.equal(ack.success, false);
  assert.equal(w.graph.calls.length, 0);
});

test('the scene action sends a text and an image, resolves no output, the widget follows', async (t) => {
  const w = await world(t, { config: { ...BASE_CONFIG, daily_limit: 10 } });
  const ack = await send(w, {
    recipient: 'alice',
    text: 'Garage open',
    image: 'https://example.com/garage.jpg',
  });
  assert.equal(ack.success, true);
  assert.equal(ack.data?.outputs, undefined);
  assert.deepEqual(w.graph.sent, [
    {
      recipient: { id: PSIDS.alice },
      messaging_type: 'UPDATE',
      message: { text: 'Garage open' },
    },
    {
      recipient: { id: PSIDS.alice },
      messaging_type: 'UPDATE',
      message: {
        attachment: {
          type: 'image',
          payload: { url: 'https://example.com/garage.jpg', is_reusable: false },
        },
      },
    },
  ]);
  const content = rows(await widget(w));
  assert.equal(content['Sent in 24 h'], '2 / 10');
  assert.notEqual(content['Last sent'], 'Never');
  assert.ok(w.fake.widgetRefreshes.length > 0);
  // A PSID typed directly works too.
  assert.equal((await send(w, { recipient: PSIDS.alice, text: 'x' })).success, true);
});

test('outside the 24-hour window (10/2018278): red, named, the trigger tells it apart', async (t) => {
  const w = await world(t);
  const ack = await send(w, { recipient: 'Bob', text: 'x' });
  assert.equal(ack.success, false);
  assert.equal(
    ack.error.en,
    'Not sent: Bob has not written to the page for 24 h: Meta refuses the message until they do.',
  );
  assert.ok(ack.error.fr && ack.error.de && ack.error.es);
  assert.deepEqual(failures(w)[0].data, {
    reason: 'outside_window',
    origin: 'scene_action',
    recipient: 'Bob',
    error: 'Bob has not written to the page for 24 h: Meta refuses the message until they do',
  });
  assert.equal(rows(await widget(w))['Last failure'], 'Outside 24 h: Bob');
  // Refused after the token was accepted: not counted, the status stays green.
  assert.equal(w.app.history.count(), 0);
  assert.equal(w.fake.connectionStatus.connected, true);
  // Once Bob writes to the page again, the message goes and the failure row clears.
  w.graph.lastWrote[PSIDS.bob] = w.clock.time.getTime();
  assert.equal((await send(w, { recipient: 'Bob', text: 'x' })).success, true);
  assert.equal(w.graph.sent[0].messaging_type, 'UPDATE');
  assert.equal(rows(await widget(w))['Last failure'], undefined);
});

test('a person who blocked the page (551), a PSID unknown to the page, an app in development', async (t) => {
  const w = await world(t);
  w.graph.blocked.add(PSIDS.alice);
  const blocked = await send(w, { recipient: 'Alice', text: 'x' });
  assert.match(blocked.error.en, /Alice is not available on Messenger right now/);
  const unknown = await send(w, { recipient: PSIDS.carol, text: 'x' });
  assert.match(unknown.error.en, /Messenger knows no one with the PSID of …0003 for this page/);
  w.graph.queue.push(ANSWERS.development());
  const development = await send(w, { recipient: 'Bob', text: 'x' });
  assert.match(development.error.fr, /l'appli Meta est en mode développement : Bob/);
  assert.equal(w.fake.connectionStatus.connected, true);
});

test('a scene action failure is red, with the reason in every language', async (t) => {
  const w = await world(t);
  for (const [fields, fr] of [
    [{ recipient: 'Kitchen', text: 'x' }, /« Kitchen » n'est ni un destinataire/],
    [{ recipient: 'Alice' }, /le message est vide/],
    [{ recipient: 'Alice', text: 'é'.repeat(2001) }, /dépasse 2000 caractères/],
    [{ recipient: 'Alice', image: 'garage.jpg' }, /l'image doit être une adresse/],
  ]) {
    const ack = await send(w, fields);
    assert.equal(ack.success, false);
    assert.match(ack.error.fr, fr);
    assert.ok(ack.error.en && ack.error.de && ack.error.es);
  }
  assert.equal(posts(w).length, 0);
  // An image Meta cannot download: the text went, the image is said.
  const image = await send(w, {
    recipient: 'Alice',
    text: 'x',
    image: 'https://unreachable.test/a',
  });
  assert.equal(image.success, false);
  assert.match(image.error.en, /Meta could not take the image: \(#100\) Upload attachment failure/);
  assert.equal(w.graph.sent.length, 1);
  assert.equal(w.app.history.count(), 1);
});

test('rate limits (613, 4): red, not counted, the status stays green, once per 15 minutes', async (t) => {
  const w = await world(t);
  w.graph.queue.push(ANSWERS.rateLimit(), ANSWERS.appLimit());
  const first = await send(w, { recipient: 'Alice', text: 'x' });
  assert.match(first.error.en, /Meta refuses more messages for now/);
  await send(w, { recipient: 'Alice', text: 'x' });
  assert.equal(failures(w).length, 1);
  assert.equal(failures(w)[0].data.reason, 'rate_limited');
  assert.equal(w.app.history.count(), 0);
  assert.equal(w.fake.connectionStatus.connected, true);
  assert.equal(rows(await widget(w))['Last failure'], 'Too many messages');
  w.advance(FAILURE_EVENT_INTERVAL_MS);
  w.graph.queue.push(ANSWERS.rateLimit());
  await send(w, { recipient: 'Alice', text: 'x' });
  assert.equal(failures(w).length, 2);
});

test('a missing permission turns the status red until a message goes; a 5xx proves nothing', async (t) => {
  const w = await world(t);
  w.graph.queue.push(ANSWERS.permission());
  await send(w, { recipient: 'Alice', text: 'x' });
  assert.equal(w.fake.connectionStatus.connected, false);
  assert.match(w.fake.connectionStatus.message.en, /lacks the pages_messaging permission/);
  w.graph.queue.push(ANSWERS.temporary());
  const temporary = await send(w, { recipient: 'Alice', text: 'x' });
  assert.match(temporary.error.en, /Meta is temporarily unavailable/);
  assert.equal(w.fake.connectionStatus.connected, false);
  // Any refusal made after the token was accepted proves it works.
  await send(w, { recipient: 'Bob', text: 'x' });
  assert.equal(w.fake.connectionStatus.connected, true);
});

test('an uncertain message is counted and never sent twice; a refused connection is retried', async (t) => {
  const w = await world(t);
  w.graph.queue.push({ error: 'socket hang up', sent: true });
  const ack = await send(w, { recipient: 'Alice', text: 'x' });
  assert.equal(ack.success, false);
  assert.match(ack.error.en, /may have gone, not sent again/);
  assert.equal(posts(w).length, 1);
  assert.equal(w.app.history.count(), 1);
  w.graph.queue.push({ error: 'connect ECONNREFUSED', code: 'ECONNREFUSED', sent: false });
  assert.equal((await send(w, { recipient: 'Alice', text: 'x' })).success, true);
  assert.equal(posts(w).length, 3);
  assert.equal(w.app.history.count(), 2);
});

test('the daily cap: the trigger fires once, nothing more is sent, the window slides', async (t) => {
  const w = await world(t, { config: { ...BASE_CONFIG, daily_limit: 2 } });
  await send(w, { recipient: 'Alice', text: '1' });
  w.advance(HOUR / 2);
  await send(w, { recipient: 'Alice', text: '2' });
  const capped = await send(w, { recipient: 'Alice', text: '3' });
  assert.equal(capped.success, false);
  assert.match(capped.error.fr, /plafond quotidien/);
  assert.equal(w.graph.sent.length, 2);
  const caps = w.fake.sceneEvents.filter((entry) => entry.key === TRIGGERS.DAILY_LIMIT);
  assert.deepEqual(
    caps.map((entry) => entry.data),
    [{ limit: 2 }],
  );
  assert.equal(rows(await widget(w))['Sent in 24 h'], '2 / 2');
  w.graph.lastWrote[PSIDS.alice] = w.clock.time.getTime() + 24 * HOUR; // Alice writes again
  w.advance(23 * HOUR + HOUR / 2 + 1); // the first one leaves the window
  assert.equal((await send(w, { recipient: 'Alice', text: '4' })).success, true);
});

test('a text and an image need two places under the cap', async (t) => {
  const w = await world(t, { config: { ...BASE_CONFIG, daily_limit: 1 } });
  const ack = await send(w, { recipient: 'Alice', text: 'x', image: 'https://example.com/a.png' });
  assert.equal(ack.success, false);
  assert.match(ack.error.en, /daily cap/);
  assert.equal(w.graph.sent.length, 1);
});

test('the count survives a restart (stored under /data)', async (t) => {
  const first = await world(t);
  await send(first, { recipient: 'Alice', text: 'x' });
  const second = await world(t, { stored: first.store.data });
  assert.equal(second.app.history.count(), 1);
});

test('Gladys messages go to the recipient of "My account", in plain text, acked within 5 s', async (t) => {
  const w = await world(t);
  const ack = await w.fake.sendMessage({ recipient: 'alice' }, { text: 'Hello **you**' });
  assert.equal(ack.success, true);
  assert.deepEqual(w.graph.sent[0], {
    recipient: { id: PSIDS.alice },
    messaging_type: 'UPDATE',
    message: { text: 'Hello you' },
  });
  assert.ok(posts(w).every((call) => call.timeoutMs <= 4000));
  // A raw PSID in "My account" is refused: only the names the admin listed.
  const raw = await w.fake.sendMessage({ recipient: PSIDS.alice }, { text: 'x' });
  assert.equal(raw.success, false);
  assert.match(JSON.stringify(raw.error), /neither a recipient of the list/);
  await w.fake.sendMessage({ recipient: 'Alice' }, { text: 'x' });
  assert.equal(w.graph.sent.length, 2);
  // No recipient: the user receives nothing, without error.
  assert.equal((await w.fake.sendMessage({}, { text: 'x' })).success, true);
  assert.equal(w.graph.sent.length, 2);
  // A long answer of the brain is cut, not refused.
  await w.fake.sendMessage({ recipient: 'Alice' }, { text: 'a'.repeat(3000) });
  assert.equal(Array.from(w.graph.sent[2].message.text).length, 2000);
});

test('the camera image of a Gladys message is uploaded after the text, after the ack', async (t) => {
  const w = await world(t);
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]).toString('base64');
  const ack = await w.fake.sendMessage(
    { recipient: 'Alice' },
    { text: 'Motion', file: `image/jpg;base64,${jpeg}` },
  );
  assert.equal(ack.success, true);
  await w.app.settled();
  assert.equal(w.graph.sent.length, 2);
  const upload = w.graph.sent[1];
  assert.deepEqual(upload.recipient, { id: PSIDS.alice });
  assert.equal(upload.messaging_type, 'UPDATE');
  assert.deepEqual(upload.message, {
    attachment: { type: 'image', payload: { is_reusable: false } },
  });
  assert.deepEqual(upload.filedata, { size: 10, type: 'image/jpeg' });
  assert.ok(posts(w)[1].timeoutMs > 4000);
  assert.equal(w.app.history.count(), 2);
});

test('a Gladys message that fails is an error for the core, in English, and fires the trigger', async (t) => {
  const w = await world(t);
  const ack = await w.fake.sendMessage({ recipient: 'Bob' }, { text: 'x' });
  assert.equal(ack.success, false);
  assert.match(JSON.stringify(ack.error), /Messenger: Bob has not written to the page for 24 h/);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(failures(w)[0].data.origin, 'gladys_message');
});

test('the check: the page, the people who wrote with their PSID, the 24-hour window', async (t) => {
  const w = await world(t);
  const ack = await w.fake.action(ACTION_KEY, {});
  assert.equal(ack.success, true);
  assert.equal(
    ack.data.message.en,
    `Token accepted for the page "${PAGE.name}". ` +
      `Latest people who wrote to the page (name = PSID): Alice Martin = ${PSIDS.alice}; Bob Durand = ${PSIDS.bob}. ` +
      'Recipients: Alice conversation active in the last 24 h; Bob no activity in 24 h, window closed.',
  );
  assert.equal(posts(w).length, 0);
  assert.equal(w.app.history.count(), 0);
});

test('the check with a refused token, a missing permission, or without recipients', async (t) => {
  const w = await world(t, { config: { ...BASE_CONFIG, page_token: 'EAAinvalid' } });
  const refused = await w.fake.action(ACTION_KEY, {});
  assert.equal(refused.success, false);
  assert.match(refused.error.en, /^Check failed: Meta refuses the page token/);
  await w.fake.configUpdated({ ...BASE_CONFIG, recipients: '' });
  w.graph.queue.push(undefined, ANSWERS.permission());
  const partial = await w.fake.action(ACTION_KEY, {});
  assert.equal(partial.success, false);
  assert.match(partial.error.en, /^Token accepted .* Conversations not listed: the token lacks/);
  const empty = await w.fake.action(ACTION_KEY, {});
  assert.equal(empty.success, true);
  assert.match(empty.data.message.es, /Todavía no hay ningún destinatario en la lista\.$/);
  w.graph.lastWrote = {};
  const nobody = await w.fake.action(ACTION_KEY, {});
  assert.match(nobody.data.message.fr, /Personne n'a encore écrit à la page/);
});

test('the widget button runs the check; its rows and button can be hidden', async (t) => {
  const w = await world(t);
  const ack = await w.fake.widgetAction(WIDGET_KEY, CHECK_ACTION, {}, { settings: {} });
  assert.equal(ack.success, true);
  assert.ok(ack.data.message.en.length <= 200);
  const unknown = await w.fake.widgetAction(WIDGET_KEY, 'other', {}, { settings: {} });
  assert.equal(unknown.success, false);
  const full = await widget(w, {}, 'fr');
  assert.equal(full.components.length, 2);
  assert.equal(full.components[1].label, 'Vérifier');
  w.graph.queue.push(ANSWERS.rateLimit());
  await send(w, { recipient: 'Alice', text: 'x' });
  assert.equal((await widget(w)).components[0].items.length, 4);
  const bare = await widget(w, { show_last_failure: false, show_check_button: false });
  assert.equal(bare.components.length, 1);
  assert.equal(bare.components[0].items.length, 3);
});

test('an unreadable entry is ignored: the others keep working, the widget and the check say it', async (t) => {
  const w = await world(t, {
    config: { ...BASE_CONFIG, recipients: `${BASE_CONFIG.recipients}; Typo; Carl = abc` },
  });
  assert.equal(w.fake.connectionStatus.connected, true);
  assert.equal((await send(w, { recipient: 'Alice', text: 'x' })).success, true);
  assert.equal(rows(await widget(w)).Recipients, '2 ignored');
  const check = await w.fake.action(ACTION_KEY, {});
  assert.equal(check.success, false);
  assert.match(check.error.en, /Entries ignored \(unreadable or repeated\): Typo, Carl\.$/);
});

test('a refused token stays red across reconnections, without a green blink', async (t) => {
  const w = await world(t, { config: { ...BASE_CONFIG, page_token: 'EAAinvalid' } });
  await w.gladys.disconnect();
  await w.gladys.connect();
  assert.ok(w.fake.connectionStatuses.every((status) => status.connected === false));
});

test('a scene action holds in its deadline: no second try without time left', async (t) => {
  let time = 0;
  const w = await createWorld();
  t.after(() => w.app.stop());
  // A world on a clock the network moves: each failed try costs 10 s.
  const { registerHandlers } = await import('../src/app.js');
  const { createFakeGladys } = await import('@gladysassistant/integration-sdk/testing');
  const gladys = createFakeGladys({ config: BASE_CONFIG });
  const calls = [];
  const request = async (url, options) => {
    calls.push(url);
    if (options.method === 'POST') {
      time += options.timeoutMs;
      throw Object.assign(new Error('timeout'), { code: 'ETIMEDOUT', sent: false });
    }
    return w.graph.request(url, options);
  };
  const app = registerHandlers(gladys, { request, store: w.store, clock: () => time });
  t.after(() => app.stop());
  await gladys.connect();
  const ack = await gladys.fake.sceneAction(SCENE_ACTION_KEY, {
    recipient: 'Alice',
    text: 'x',
    image: 'https://example.com/a.png',
  });
  assert.equal(ack.success, false);
  // Text: 10 s, a second try of 10 s, then the text fails and the image is not tried.
  assert.match(ack.error.en, /Meta unreachable/);
  assert.equal(calls.filter((url) => url.endsWith('/messages')).length, 2);
  assert.ok(time <= 25_000);
});

test('a permission code with an unknown subcode does not turn the status red', async (t) => {
  const w = await world(t);
  const { graphError } = await import('./helpers/fakeGraph.js');
  w.graph.queue.push(
    graphError(400, 10, '(#10) Another app is controlling this thread now', 2018300),
  );
  const ack = await send(w, { recipient: 'Alice', text: 'x' });
  assert.equal(ack.success, false);
  assert.match(ack.error.en, /message refused by Meta/);
  assert.equal(w.fake.connectionStatus.connected, true);
});

test('stop() waits 5 s at most for an image upload, then flushes; nothing new goes after', async (t) => {
  const w = await world(t);
  let release;
  w.graph.queue.push(undefined); // the text goes normally
  const original = w.graph.request;
  w.graph.request = async (url, options) => {
    if (String(options.headers?.['content-type']).startsWith('multipart')) {
      await new Promise((resolve) => {
        release = resolve;
      });
    }
    return original(url, options);
  };
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64');
  await w.fake.sendMessage(
    { recipient: 'Alice' },
    { text: 'x', file: `image/jpeg;base64,${jpeg}` },
  );
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const stopping = w.app.stop();
  await new Promise((resolve) => setImmediate(resolve));
  t.mock.timers.tick(5000);
  await stopping;
  t.mock.timers.reset();
  release?.();
  const after = await send(w, { recipient: 'Alice', text: 'x' });
  assert.equal(after.success, false);
});
