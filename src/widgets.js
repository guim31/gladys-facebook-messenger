// -----------------------------------------------------------------------------
// Dashboard widget "Facebook Messenger" (manifest `widgets`, key
// `facebook_messenger`): is the page token accepted (the page named), how
// many messages left over the last 24 hours against the daily cap, when the
// last one went out, the last failure (the recipient named), and a button
// checking the token and the recipients without messaging anyone. The
// failure row and the button can each be hidden (widget settings).
//
// Budget of the core: 8 components, 2 texts. Here: 1 status (up to 5 rows),
// 1 button.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { ACCOUNT_KINDS, failureReason } from './graph/errors.js';
import { pick } from './texts.js';

export const WIDGET_KEY = 'facebook_messenger';
export const CHECK_ACTION = 'check';

// Short texts of the widget: labels and values of status rows (≤ 40), button (≤ 24).
export const TEXT = {
  state: { en: 'Messenger', fr: 'Messenger', de: 'Messenger', es: 'Messenger' },
  ready: { en: 'Ready', fr: 'Prêt', de: 'Bereit', es: 'Listo' },
  notConfigured: {
    en: 'Not configured',
    fr: 'Non configuré',
    de: 'Nicht konfiguriert',
    es: 'Sin configurar',
  },
  tokenRefused: {
    en: 'Token refused',
    fr: 'Jeton refusé',
    de: 'Token abgelehnt',
    es: 'Token rechazado',
  },
  sent: {
    en: 'Sent in 24 h',
    fr: 'Envoyés en 24 h',
    de: 'In 24 h gesendet',
    es: 'Enviados en 24 h',
  },
  lastSent: { en: 'Last sent', fr: 'Dernier envoi', de: 'Zuletzt gesendet', es: 'Último envío' },
  never: { en: 'Never', fr: 'Jamais', de: 'Nie', es: 'Nunca' },
  recipients: { en: 'Recipients', fr: 'Destinataires', de: 'Empfänger', es: 'Destinatarios' },
  ignored: { en: 'ignored', fr: 'ignorée(s)', de: 'ignoriert', es: 'ignorada(s)' },
  lastError: { en: 'Last failure', fr: 'Dernier échec', de: 'Letzter Fehler', es: 'Último fallo' },
  check: {
    en: 'Check recipients',
    fr: 'Vérifier',
    de: 'Empfänger prüfen',
    es: 'Comprobar',
  },
};

// The failure reasons (src/graph/errors.js), short enough for a status row
// with a recipient name (≤ 40 in all).
export const REASON_TEXT = {
  configuration: {
    en: 'Configuration incomplete',
    fr: 'Configuration incomplète',
    de: 'Konfiguration unvollständig',
    es: 'Configuración incompleta',
  },
  token: {
    en: 'Token refused',
    fr: 'Jeton refusé',
    de: 'Token abgelehnt',
    es: 'Token rechazado',
  },
  outside_window: {
    en: 'Outside 24 h',
    fr: 'Hors 24 h',
    de: 'Außerhalb 24 h',
    es: 'Fuera de 24 h',
  },
  recipient: {
    en: 'Recipient refused',
    fr: 'Destinataire refusé',
    de: 'Empfänger abgelehnt',
    es: 'Destinatario rechazado',
  },
  message: {
    en: 'Message refused',
    fr: 'Message refusé',
    de: 'Nachricht abgelehnt',
    es: 'Mensaje rechazado',
  },
  daily_limit: {
    en: 'Daily cap reached',
    fr: 'Plafond quotidien atteint',
    de: 'Tageslimit erreicht',
    es: 'Límite diario alcanzado',
  },
  rate_limited: {
    en: 'Too many messages',
    fr: 'Trop de messages',
    de: 'Zu viele Nachrichten',
    es: 'Demasiados mensajes',
  },
  unavailable: {
    en: 'Meta unavailable',
    fr: 'Meta indisponible',
    de: 'Meta nicht verfügbar',
    es: 'Meta no disponible',
  },
  uncertain: {
    en: 'No answer',
    fr: 'Pas de réponse',
    de: 'Keine Antwort',
    es: 'Sin respuesta',
  },
};

/** A failure reason with the recipient at fault, for a status row (≤ 40). */
export function reasonLine(kind, recipient, language) {
  const reason = failureReason(kind);
  const text = pick(REASON_TEXT[reason], language);
  if (!recipient || !['outside_window', 'recipient'].includes(reason)) {
    return text;
  }
  const line = `${text}: ${recipient}`;
  return line.length > 40 ? `${line.slice(0, 39)}…` : line;
}

/**
 * A time of the last days, in the time zone of the process (Gladys injects
 * TZ): the hour today, the date and hour before.
 * @param {string} iso
 * @param {string} language
 * @param {Date} now
 */
export function formatWhen(iso, language, now) {
  const date = new Date(iso);
  const time = date.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' });
  if (date.toDateString() === now.toDateString()) {
    return time;
  }
  const day = date.toLocaleDateString(language, { day: 'numeric', month: 'short' });
  return `${day} ${time}`.slice(0, 40);
}

function stateRow(configured, tokenRefused, page, language) {
  const row = (key, color, icon) => ({
    label: pick(TEXT.state, language),
    value: pick(TEXT[key], language),
    color,
    ...(icon ? { icon } : {}),
  });
  if (!configured) {
    return row('notConfigured', WIDGET_COLORS.WARNING);
  }
  if (tokenRefused) {
    return row('tokenRefused', WIDGET_COLORS.DANGER, 'alert-triangle');
  }
  const ready = row('ready', WIDGET_COLORS.SUCCESS, 'check-circle');
  // The page the token speaks for, once Meta said it.
  return page ? { ...ready, value: page.length > 40 ? `${page.slice(0, 39)}…` : page } : ready;
}

/**
 * The content of the widget.
 * @param {object} state
 * @param {boolean} state.configured
 * @param {boolean} [state.tokenRefused] Meta refused the page token of this configuration
 * @param {string|null} [state.page] the name of the page of the token
 * @param {number} [state.ignored] entries of the recipient list that could not be read
 * @param {number} state.count messages counted over the last 24 hours
 * @param {number} state.limit the daily cap
 * @param {string|null} state.lastSent ISO time of the last message accepted
 * @param {{ kind: string, at: string, recipient?: string|null }|null} state.lastError
 * @param {Date} state.now
 * @param {string} language
 * @param {{ show_last_failure?: boolean, show_check_button?: boolean }} [settings] widget settings
 */
export function buildWidgetContent(
  {
    configured,
    tokenRefused = false,
    page = null,
    ignored = 0,
    count,
    limit,
    lastSent,
    lastError,
    now,
  },
  language,
  settings = {},
) {
  const showFailure = settings?.show_last_failure !== false;
  const showCheck = settings?.show_check_button !== false;
  let sentColor = WIDGET_COLORS.NEUTRAL;
  if (count >= limit) {
    sentColor = WIDGET_COLORS.DANGER;
  } else if (count >= limit * 0.8) {
    sentColor = WIDGET_COLORS.WARNING;
  }
  const items = [
    stateRow(configured, tokenRefused, page, language),
    { label: pick(TEXT.sent, language), value: `${count} / ${limit}`, color: sentColor },
    {
      label: pick(TEXT.lastSent, language),
      value: lastSent ? formatWhen(lastSent, language, now) : pick(TEXT.never, language),
      color: WIDGET_COLORS.NEUTRAL,
    },
  ];
  if (ignored > 0) {
    items.push({
      label: pick(TEXT.recipients, language),
      value: `${ignored} ${pick(TEXT.ignored, language)}`,
      color: WIDGET_COLORS.WARNING,
    });
  }
  // A refused token is already the state row: not said twice.
  if (showFailure && lastError && !(tokenRefused && ACCOUNT_KINDS.has(lastError.kind))) {
    items.push({
      label: pick(TEXT.lastError, language),
      value: reasonLine(lastError.kind, lastError.recipient, language),
      color: WIDGET_COLORS.WARNING,
    });
  }
  const components = [{ type: 'status', items }];
  if (showCheck) {
    components.push({
      type: 'button',
      label: pick(TEXT.check, language),
      icon: 'check-circle',
      style: 'secondary',
      action: { key: CHECK_ACTION },
    });
  }
  return { ttl_seconds: 300, components };
}
