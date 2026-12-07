// -----------------------------------------------------------------------------
// The integration: wires the Gladys SDK to the Messenger Send API.
//
// - Scene action `send_message`: a text and/or an image by URL to one
//   recipient (a name of the list or a PSID).
// - onSendMessage: Gladys sends a message to ONE user (a scene "Send a
//   message", the replies of the brain, the system messages). Users who chose
//   a recipient in "My account" receive it on Messenger; a camera image
//   follows as an uploaded attachment.
// - Action `test_connection` and the widget button: the token is checked
//   (GET /me), then the latest conversations of the page are listed, with the
//   PSID of each person and whether the recipients of the list wrote in the
//   last 24 hours. Nobody is messaged.
// - The token is checked when the configuration is applied: the status turns
//   red when Meta refuses it, green again on the next accepted call.
// - Daily cap: every message that may have reached Meta counts over a sliding
//   24 h window (src/history.js); beyond the cap nothing is sent and the
//   `daily_limit_reached` trigger fires once.
// - No message is sent twice when its fate is unknown (timeout after the body
//   left). Only a request that surely never left (DNS, refused connection) is
//   tried a second time, and never for a Gladys message (ack within 5 s).
// - Trigger `delivery_failed`: at most once per reason per 15 minutes, so a
//   scene answering it with another message cannot loop.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { normalizeConfig, normalizeContact } from './config.js';
import { GraphClient } from './graph/client.js';
import {
  ACCOUNT_KINDS,
  ERROR_KINDS,
  GraphError,
  RECIPIENT_KINDS,
  failureReason,
} from './graph/errors.js';
import { httpRequest } from './graph/http.js';
import { History, WINDOW_MS } from './history.js';
import { createFailureLog } from './log.js';
import { fromGladysMessage, fromSceneAction } from './message.js';
import { Store } from './store.js';
import { ActionFailure, REPORT_TEXT, each, errorText, errorTexts } from './texts.js';
import { CHECK_ACTION, WIDGET_KEY, buildWidgetContent } from './widgets.js';

export { ActionFailure };

const logger = createLogger({ name: 'messenger' });

export const ACTION_KEY = 'test_connection';
export const SCENE_ACTION_KEY = 'send_message';
export const TRIGGERS = {
  FAILED: 'delivery_failed',
  DAILY_LIMIT: 'daily_limit_reached',
};

export const FAILURE_EVENT_INTERVAL_MS = 15 * 60 * 1000;
// Gladys waits 5 s for the ack of a message: answer before, even if Meta is slow.
export const MESSAGE_TIMEOUT_MS = 4000;
// One call of the scene action or the check.
export const ACTION_TIMEOUT_MS = 10_000;
// The whole of a scene action (its parts and their second tries): under its 30 s.
export const ACTION_DEADLINE_MS = 25_000;
// No second try with less time left than this.
export const RETRY_MIN_MS = 3000;
// stop() waits that long at most for the image uploads (Docker kills after 10 s).
export const STOP_WAIT_MS = 5000;
// The camera image of a Gladys message goes after the ack: an upload may be slow.
export const IMAGE_TIMEOUT_MS = 30_000;
// People listed by the check (the action report stays readable).
export const MAX_PEOPLE = 10;

/**
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {object} [options] replaced by the tests
 * @param {typeof httpRequest} [options.request]
 * @param {{ load(): Promise<object>, save(data: object): Promise<void>, flush(): Promise<void> }} [options.store]
 * @param {() => Date} [options.now]
 */
export function registerHandlers(gladys, options = {}) {
  const {
    request = httpRequest,
    store = new Store(),
    now = () => new Date(),
    clock = () => performance.now(),
  } = options;

  const history = new History({ store, now });
  const loaded = history.load();

  let config = normalizeConfig({});
  let configError = new GraphError(ERROR_KINDS.NOT_CONFIGURED, 'Not configured yet');
  let client = null;
  let accountError = null; // Meta refused the page token of this configuration
  let page = null; // { id, name } of the token, once Meta said it
  let appliedToken = null; // the token (and page id) applied last
  let generation = 0; // bumped at each configuration: stale answers are ignored
  let inFlight = 0; // messages being sent: they hold a place under the cap
  let lastStatus = null; // the last connection status published, to publish changes only
  let stopped = false;
  const background = new Set(); // image uploads after the ack of a Gladys message
  const lastFailureEvent = new Map(); // reason → time of the last delivery_failed event
  const statusLog = createFailureLog(logger, { recovered: 'Connection status published again' });
  const deliveryLog = createFailureLog(logger, { recovered: 'Meta takes messages again' });
  const tokenLog = createFailureLog(logger, { recovered: 'Meta accepts the page token' });

  // --- Gladys side effects, never fatal --------------------------------------

  async function publishStatus() {
    const error = configError ?? accountError;
    const message = error ? errorTexts(error) : undefined;
    const key = JSON.stringify([error === null, message ?? null]);
    if (key === lastStatus || !gladys.connected) {
      return;
    }
    try {
      await (error ? gladys.setConnectionStatus(false, message) : gladys.setConnectionStatus(true));
      lastStatus = key;
      statusLog.ok();
    } catch (err) {
      statusLog.fail(`Cannot publish the connection status: ${err.message}`);
    }
  }

  async function fire(key, data) {
    try {
      await gladys.publishSceneEvent(key, data);
    } catch (err) {
      logger.warn(`Cannot fire the "${key}" trigger: ${err.message}`);
    }
  }

  function refreshWidget() {
    try {
      gladys.requestWidgetRefresh(WIDGET_KEY);
    } catch (err) {
      logger.debug(`Widget refresh not requested: ${err.message}`);
    }
  }

  /** What a call to Meta says of the page token; publishes the changes. */
  async function noteAccount(current, err) {
    if (current !== generation) {
      return;
    }
    if (err && ACCOUNT_KINDS.has(err.kind)) {
      tokenLog.fail(`Page token refused: ${err.message}`);
      if (accountError?.kind !== err.kind || accountError?.detail !== err.detail) {
        accountError = err;
        refreshWidget();
        await publishStatus();
      }
    } else if (!err || err.tokenAccepted) {
      // A success, or a refusal Meta made after accepting the token. A rate
      // limit or a 5xx proves nothing and keeps a refusal.
      tokenLog.ok();
      if (accountError) {
        accountError = null;
        refreshWidget();
        await publishStatus();
      }
    }
  }

  /** Who the token speaks for; a configured page id must be that page. */
  async function readPage(sender, settings, timeoutMs) {
    const found = await sender.page({ timeoutMs });
    if (settings.page_id && found.id !== settings.page_id) {
      throw new GraphError(ERROR_KINDS.WRONG_PAGE, 'The token is the one of another page', {
        detail: found.name.slice(0, 40),
      });
    }
    return found;
  }

  // --- Configuration -----------------------------------------------------------

  async function applyConfig(raw) {
    config = normalizeConfig(raw);
    generation += 1;
    const current = generation;
    const applied = `${config.page_token}\n${config.page_id}`;
    if (applied !== appliedToken) {
      // Another token may be good: nothing said until Meta answers. The same
      // token (a reconnection) keeps its refusal, so the status does not blink.
      accountError = null;
      page = null;
    }
    appliedToken = applied;
    if (!config.page_token) {
      configError = new GraphError(ERROR_KINDS.NOT_CONFIGURED, 'No page token');
    } else if (!config.token_valid) {
      configError = new GraphError(ERROR_KINDS.TOKEN_REFUSED, 'Invalid characters in the token', {
        detail: 'invalid characters',
      });
    } else if (!config.page_id_valid) {
      configError = new GraphError(ERROR_KINDS.INVALID_PAGE_ID, 'Invalid page id');
    } else {
      configError = null;
    }
    if (config.recipient_errors.length > 0) {
      // The valid recipients keep working: the bad entries are said in the
      // logs, the widget and the check.
      logger.warn(`${config.recipient_errors.length} recipient entry(ies) ignored`);
    }
    client = configError
      ? null
      : new GraphClient({ token: config.page_token, pageId: config.page_id, request });
    refreshWidget();
    if (!client) {
      logger.warn(`Configuration incomplete: ${configError.message}`);
      await publishStatus();
      return;
    }
    try {
      const found = await readPage(client, config, ACTION_TIMEOUT_MS);
      if (current === generation) {
        page = found;
        logger.info(`Configured: page ${found.name}, ${config.recipients.length} recipient(s)`);
      }
      await noteAccount(current, null);
    } catch (err) {
      if (ACCOUNT_KINDS.has(err.kind)) {
        await noteAccount(current, err);
      } else {
        // Meta out of reach: the next message will tell.
        logger.warn(`Cannot check the page token now: ${err.message}`);
      }
    }
    refreshWidget();
    await publishStatus();
  }

  // --- Daily cap -----------------------------------------------------------------

  // Whether the trigger fired is stored (history.data.alerted): a restart at
  // the cap does not fire it again.
  function checkLimit(limit) {
    const count = history.count();
    if (count < limit) {
      history.setAlerted(false);
      return;
    }
    if (!history.data.alerted) {
      history.setAlerted(true);
      logger.warn(`Daily cap reached: ${count} message(s) in 24 h`);
      fire(TRIGGERS.DAILY_LIMIT, { limit });
    }
  }

  /** The error of a recipient names it in the texts. */
  function withRecipient(err, recipient) {
    if (recipient && RECIPIENT_KINDS.has(err?.kind) && !err.detail) {
      err.detail = recipient.name;
    }
    return err;
  }

  // --- Deliveries ----------------------------------------------------------------

  async function sendPart(sender, part, timeoutMs) {
    return part.image
      ? sender.sendImageFile(part.envelope, part.image, { timeoutMs })
      : sender.send(part, { timeoutMs });
  }

  /**
   * Sends the parts of one message, built by `build` from the configuration
   * of the moment. Every failure (configuration, message, Meta) ends here:
   * counted when a part may be out, said on the widget, the trigger fired.
   * @param {string} origin `scene_action` or `gladys_message`
   * @param {(settings: object) => { recipient: object, parts: object[] }} build
   * @param {{ timeoutMs: number, deadlineMs?: number, retry: boolean, captured?: object }} options
   *   `timeoutMs` bounds one call, `deadlineMs` all of them (second tries included);
   *   `captured` reuses the configuration of an earlier part of the same message
   * @returns {Promise<{ recipient: object, captured: object }>}
   */
  async function deliver(origin, build, { timeoutMs, deadlineMs = timeoutMs, retry, captured }) {
    const deadline = clock() + deadlineMs;
    const left = () => Math.min(timeoutMs, Math.floor(deadline - clock()));
    await loaded;
    // Captured once: a configuration saved meanwhile must not mix settings.
    const { settings, current, sender, error } = captured ?? {
      settings: config,
      current: generation,
      sender: client,
      error: configError,
    };
    const gladysMessage = origin === 'gladys_message';
    let recipient = null;
    let sent = 0;
    try {
      if (stopped) {
        throw new GraphError(ERROR_KINDS.UNAVAILABLE, 'The integration is stopping');
      }
      if (error) {
        throw error;
      }
      const built = build(settings);
      recipient = built.recipient;
      for (const part of built.parts) {
        checkLimit(settings.daily_limit);
        // Messages still on their way count: a burst cannot overshoot the cap.
        if (history.count() + inFlight >= settings.daily_limit) {
          throw new GraphError(ERROR_KINDS.DAILY_LIMIT, 'Daily cap reached');
        }
        if (left() <= 0) {
          throw new GraphError(
            sent > 0 ? ERROR_KINDS.PARTIAL : ERROR_KINDS.UNREACHABLE,
            'No time left before the deadline',
          );
        }
        inFlight += 1;
        try {
          await sendPart(sender, part, left());
        } catch (err) {
          if (!retry || err?.kind !== ERROR_KINDS.UNREACHABLE || left() < RETRY_MIN_MS) {
            throw err;
          }
          logger.debug(`Meta not reached, second try: ${err.message}`);
          await sendPart(sender, part, left());
        } finally {
          // Released just before the message is recorded (no await in between).
          inFlight -= 1;
        }
        history.recordSent();
        sent += 1;
      }
    } catch (err) {
      withRecipient(err, recipient);
      if (err?.uncertain) {
        history.recordSent({ uncertain: true });
      }
      history.recordFailure(err?.kind ?? 'unknown', recipient?.name ?? null);
      // A Gladys message is acked within 5 s: the status is not waited for.
      const noted = noteAccount(current, err);
      if (!gladysMessage) {
        await noted;
      }
      deliveryLog.fail(`Message not sent (${origin}): ${err?.message}`);
      checkLimit(settings.daily_limit);
      refreshWidget();
      const event = failed(origin, err, recipient, settings);
      // A Gladys message is acked within 5 s: its trigger is not waited for.
      if (!gladysMessage) {
        await event;
      }
      throw err;
    }
    if (sent > 0) {
      history.clearFailure();
      deliveryLog.ok();
      logger.debug(`Message sent (${origin})`);
      const noted = noteAccount(current, null);
      if (!gladysMessage) {
        await noted;
      }
      checkLimit(settings.daily_limit);
      refreshWidget();
    }
    return { recipient, captured: { settings, current, sender, error } };
  }

  function failed(origin, err, recipient, settings) {
    const reason = failureReason(err?.kind);
    const last = lastFailureEvent.get(reason);
    if (last !== undefined && now().getTime() - last < FAILURE_EVENT_INTERVAL_MS) {
      return Promise.resolve();
    }
    lastFailureEvent.set(reason, now().getTime());
    return fire(TRIGGERS.FAILED, {
      reason,
      origin,
      recipient: recipient?.name ?? '',
      error: errorText(err, settings.language),
    });
  }

  // --- Check -------------------------------------------------------------------------

  /**
   * The token (GET /me), then the latest conversations of the page: the PSID
   * of each person, and whether each recipient of the list wrote in the last
   * 24 hours. Nothing is sent.
   */
  async function check() {
    await loaded;
    const settings = config;
    const current = generation;
    const sender = client;
    const fail = (err) =>
      new ActionFailure(each(REPORT_TEXT, (t, lang) => t.checkFailed(errorText(err, lang))));
    if (configError) {
      throw fail(configError);
    }
    let found;
    try {
      found = await readPage(sender, settings, ACTION_TIMEOUT_MS);
      if (current === generation) {
        page = found;
      }
      await noteAccount(current, null);
    } catch (err) {
      await noteAccount(current, err);
      refreshWidget();
      throw fail(err);
    }
    refreshWidget();
    let people = null;
    let listError = null;
    try {
      people = await sender.conversations({ pageId: found.id, timeoutMs: ACTION_TIMEOUT_MS });
    } catch (err) {
      listError = err;
      logger.info(`Check: conversations not listed: ${err.message}`);
    }
    const since = now().getTime() - WINDOW_MS;
    const ignored = settings.recipient_errors;
    const lines = (t, lang) => {
      const out = [t.checked(found.name)];
      if (listError) {
        out.push(t.noConversations(errorText(listError, lang)));
      } else if (people.length === 0) {
        out.push(t.nobody);
      } else {
        out.push(
          t.people(
            people
              .slice(0, MAX_PEOPLE)
              .map((person) => `${person.name} = ${person.id}`)
              .join('; '),
          ),
        );
      }
      if (settings.recipients.length === 0) {
        out.push(t.noRecipient);
      } else if (people) {
        const state = (recipient) => {
          const person = people.find((entry) => entry.id === recipient.psid);
          if (!person) {
            return t.unseen;
          }
          const time = Date.parse(person.updatedTime ?? '');
          return Number.isFinite(time) && time > since ? t.within : t.outside;
        };
        out.push(
          t.recipients(
            settings.recipients
              .map((recipient) => `${recipient.name} ${state(recipient)}`)
              .join('; '),
          ),
        );
      }
      if (ignored.length > 0) {
        out.push(t.ignored(ignored.join(', ')));
      }
      return out.join(' ');
    };
    const report = each(REPORT_TEXT, lines);
    logger.info(`Check: token accepted for ${found.name}`);
    if (listError || ignored.length > 0) {
      throw new ActionFailure(report);
    }
    return report;
  }

  // --- Handlers ----------------------------------------------------------------

  gladys.onSendMessage(async (contact, message) => {
    const values = normalizeContact(contact);
    if (values.recipient === '') {
      return; // the user chose no recipient in "My account"
    }
    let image = null;
    let recipient = null;
    let captured;
    try {
      ({ recipient, captured } = await deliver(
        'gladys_message',
        (settings) => {
          const built = fromGladysMessage(message, values, settings);
          image = built.image;
          return built;
        },
        { timeoutMs: MESSAGE_TIMEOUT_MS, retry: false },
      ));
    } catch (err) {
      // The core logs this text: the English explanation, never a token.
      throw new Error(`Messenger: ${errorText(err, 'en')}`, { cause: err });
    }
    if (image && !stopped) {
      // After the ack: an upload takes longer than the 5 s Gladys waits.
      const upload = deliver(
        'gladys_message',
        () => ({ recipient, parts: [{ image: image.image, envelope: image.envelope }] }),
        // The configuration of the text: a PSID belongs to one page.
        { timeoutMs: IMAGE_TIMEOUT_MS, retry: false, captured },
      )
        .catch(() => {}) // already recorded, logged and given to the trigger
        .finally(() => background.delete(upload));
      background.add(upload);
    }
  });

  // A scene action resolves its declared outputs (none here): a failure is
  // red in the scene.
  gladys.onSceneAction(SCENE_ACTION_KEY, async (fields) => {
    try {
      await deliver('scene_action', (settings) => fromSceneAction(fields, settings), {
        timeoutMs: ACTION_TIMEOUT_MS,
        deadlineMs: ACTION_DEADLINE_MS,
        retry: true,
      });
    } catch (err) {
      throw new ActionFailure(each(REPORT_TEXT, (t, lang) => t.failed(errorText(err, lang))));
    }
  });

  gladys.onAction(ACTION_KEY, () => check());

  gladys.onWidgetGet(WIDGET_KEY, async ({ language, settings }) => {
    await loaded;
    const { lastSent, lastError } = history.data;
    return buildWidgetContent(
      {
        configured: configError === null,
        tokenRefused: accountError !== null,
        page: page?.name ?? null,
        ignored: config.recipient_errors.length,
        count: history.count(),
        limit: config.daily_limit,
        lastSent,
        lastError,
        now: now(),
      },
      language,
      settings,
    );
  });

  gladys.onWidgetAction(WIDGET_KEY, async (actionKey) => {
    if (actionKey !== CHECK_ACTION) {
      throw new ActionFailure(each(REPORT_TEXT, (t) => t.checkFailed(`"${actionKey}"`)));
    }
    // A toast holds 200 characters.
    const fit = (report) =>
      each(report, (text) => (text.length > 200 ? `${text.slice(0, 199)}…` : text));
    try {
      return fit(await check());
    } catch (err) {
      if (err instanceof ActionFailure) {
        throw new ActionFailure(fit(err.message));
      }
      throw err;
    }
  });

  gladys.onConfigUpdated((raw) => applyConfig(raw));

  gladys.on('connected', async () => {
    lastStatus = null; // a new connection: publish the status again
    try {
      await applyConfig(gladys.config);
    } catch (err) {
      logger.error('Cannot apply the configuration', err);
    }
  });

  return {
    history,
    get config() {
      return config;
    },
    /** Resolves once the image uploads started so far are over (tests). */
    settled: () => Promise.all([...background]),
    async stop() {
      stopped = true;
      generation += 1;
      // Bounded: Docker kills the container 10 s after SIGTERM, the count must be flushed before.
      let timer;
      await Promise.race([
        Promise.all([...background]),
        new Promise((resolve) => {
          timer = setTimeout(resolve, STOP_WAIT_MS);
          timer.unref?.();
        }),
      ]);
      clearTimeout(timer);
      await history.flush();
    },
  };
}
