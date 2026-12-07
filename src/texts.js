// -----------------------------------------------------------------------------
// Texts the integration sends to Gladys outside the widget (src/widgets.js):
// connection status, action reports, errors. Four languages, the four of the
// Gladys interface; German says "du", Spanish "usted". test/i18n.test.js
// checks every table.
// -----------------------------------------------------------------------------

import { ERROR_KINDS } from './graph/errors.js';

export const LANGUAGE_FALLBACK = 'en';

export const pick = (text, language) => text[language] ?? text[LANGUAGE_FALLBACK];

/** Applies `render` to each language of a table of functions or texts. */
export const each = (table, render) =>
  Object.fromEntries(Object.entries(table).map(([lang, value]) => [lang, render(value, lang)]));

/**
 * A failed user action: Gladys shows in red what a handler throws, in green
 * what it returns. The message is the multi-language object of the report.
 */
export class ActionFailure extends Error {
  constructor(text) {
    super(text.en);
    this.message = text;
  }
}

// One short explanation per error kind (src/graph/errors.js). `%s` is the
// detail: a recipient name, the words of Meta.
export const ERROR_TEXT = {
  [ERROR_KINDS.NOT_CONFIGURED]: {
    en: 'no page access token: paste it in the configuration',
    fr: "aucun jeton d'accès de page : collez-le dans la configuration",
    de: 'kein Seiten-Zugriffstoken: Füge es in der Konfiguration ein',
    es: 'no hay token de acceso de página: péguelo en la configuración',
  },
  [ERROR_KINDS.INVALID_PAGE_ID]: {
    en: 'the page ID must be the number of the page (digits only)',
    fr: "l'ID de page doit être le numéro de la page (chiffres seuls)",
    de: 'die Seiten-ID muss die Nummer der Seite sein (nur Ziffern)',
    es: 'el ID de página debe ser el número de la página (solo cifras)',
  },
  [ERROR_KINDS.TOKEN_REFUSED]: {
    en: 'Meta refuses the page token (%s): generate a new one',
    fr: 'Meta refuse le jeton de page (%s) : générez-en un nouveau',
    de: 'Meta lehnt das Seitentoken ab (%s): Erzeuge ein neues',
    es: 'Meta rechaza el token de página (%s): genere uno nuevo',
  },
  [ERROR_KINDS.NOT_PAGE_TOKEN]: {
    en: 'this token is a user token: paste the access token of the page',
    fr: "ce jeton est un jeton d'utilisateur : collez le jeton d'accès de la page",
    de: 'dieses Token ist ein Benutzertoken: Füge das Zugriffstoken der Seite ein',
    es: 'este token es de usuario: pegue el token de acceso de la página',
  },
  [ERROR_KINDS.WRONG_PAGE]: {
    en: 'the token belongs to the page %s, not to the page ID of the configuration',
    fr: "le jeton appartient à la page %s, pas à l'ID de page de la configuration",
    de: 'das Token gehört zur Seite %s, nicht zur Seiten-ID der Konfiguration',
    es: 'el token pertenece a la página %s, no al ID de página de la configuración',
  },
  [ERROR_KINDS.PERMISSION_MISSING]: {
    en: 'the token lacks the pages_messaging permission (%s)',
    fr: "le jeton n'a pas la permission pages_messaging (%s)",
    de: 'dem Token fehlt die Berechtigung pages_messaging (%s)',
    es: 'al token le falta el permiso pages_messaging (%s)',
  },
  [ERROR_KINDS.PAGE_BLOCKED]: {
    en: 'Meta temporarily blocks messages from this page (policy)',
    fr: 'Meta bloque temporairement les messages de cette page (règles)',
    de: 'Meta sperrt vorübergehend Nachrichten dieser Seite (Richtlinien)',
    es: 'Meta bloquea temporalmente los mensajes de esta página (normas)',
  },
  [ERROR_KINDS.UNKNOWN_RECIPIENT]: {
    en: '"%s" is neither a recipient of the list nor a PSID',
    fr: "« %s » n'est ni un destinataire de la liste ni un PSID",
    de: '„%s“ ist weder ein Empfänger der Liste noch eine PSID',
    es: '«%s» no es un destinatario de la lista ni un PSID',
  },
  [ERROR_KINDS.RECIPIENT_NOT_FOUND]: {
    en: 'Messenger knows no one with the PSID of %s for this page',
    fr: 'Messenger ne connaît personne avec le PSID de %s pour cette page',
    de: 'Messenger kennt niemanden mit der PSID von %s für diese Seite',
    es: 'Messenger no conoce a nadie con el PSID de %s para esta página',
  },
  [ERROR_KINDS.OUTSIDE_WINDOW]: {
    en: '%s has not written to the page for 24 h: Meta refuses the message until they do',
    fr: "%s n'a pas écrit à la page depuis 24 h : Meta refuse le message jusqu'à son prochain message",
    de: '%s hat der Seite seit 24 h nicht geschrieben: Meta lehnt die Nachricht ab, bis die Person schreibt',
    es: '%s no ha escrito a la página en 24 h: Meta rechaza el mensaje hasta que escriba',
  },
  [ERROR_KINDS.PERSON_UNAVAILABLE]: {
    en: '%s is not available on Messenger right now (blocked the page or left)',
    fr: "%s n'est pas joignable sur Messenger pour l'instant (page bloquée ou compte fermé)",
    de: '%s ist gerade nicht auf Messenger erreichbar (Seite blockiert oder Konto weg)',
    es: '%s no está disponible en Messenger ahora (bloqueó la página o se fue)',
  },
  [ERROR_KINDS.APP_IN_DEVELOPMENT]: {
    en: 'the Meta app is in development mode: %s must be one of its testers',
    fr: "l'appli Meta est en mode développement : %s doit être l'un de ses testeurs",
    de: 'die Meta-App ist im Entwicklungsmodus: %s muss einer ihrer Tester sein',
    es: 'la aplicación de Meta está en modo desarrollo: %s debe ser uno de sus probadores',
  },
  [ERROR_KINDS.EMPTY_MESSAGE]: {
    en: 'the message is empty: fill in a text or an image',
    fr: 'le message est vide : remplissez un texte ou une image',
    de: 'die Nachricht ist leer: Fülle einen Text oder ein Bild aus',
    es: 'el mensaje está vacío: rellene un texto o una imagen',
  },
  [ERROR_KINDS.TOO_LONG]: {
    en: 'the text is over 2000 characters, the limit of Messenger',
    fr: 'le texte dépasse 2000 caractères, la limite de Messenger',
    de: 'der Text ist länger als 2000 Zeichen, die Grenze von Messenger',
    es: 'el texto supera 2000 caracteres, el límite de Messenger',
  },
  [ERROR_KINDS.INVALID_IMAGE]: {
    en: 'the image must be an http(s):// address',
    fr: "l'image doit être une adresse http(s)://",
    de: 'das Bild muss eine http(s)://-Adresse sein',
    es: 'la imagen debe ser una dirección http(s)://',
  },
  [ERROR_KINDS.IMAGE_REFUSED]: {
    en: 'Meta could not take the image: %s',
    fr: "Meta n'a pas pu prendre l'image : %s",
    de: 'Meta konnte das Bild nicht übernehmen: %s',
    es: 'Meta no pudo recoger la imagen: %s',
  },
  [ERROR_KINDS.REFUSED]: {
    en: 'message refused by Meta: %s',
    fr: 'message refusé par Meta : %s',
    de: 'Nachricht von Meta abgelehnt: %s',
    es: 'mensaje rechazado por Meta: %s',
  },
  [ERROR_KINDS.DAILY_LIMIT]: {
    en: 'daily cap of the configuration reached: nothing sent',
    fr: 'plafond quotidien de la configuration atteint : rien envoyé',
    de: 'Tageslimit der Konfiguration erreicht: nichts gesendet',
    es: 'límite diario de la configuración alcanzado: no se envió nada',
  },
  [ERROR_KINDS.RATE_LIMITED]: {
    en: 'Meta refuses more messages for now: try again later',
    fr: "Meta refuse d'autres messages pour l'instant : réessayez plus tard",
    de: 'Meta nimmt gerade keine weiteren Nachrichten an: Versuche es später erneut',
    es: 'Meta no acepta más mensajes por ahora: inténtelo más tarde',
  },
  [ERROR_KINDS.UNAVAILABLE]: {
    en: 'Meta is temporarily unavailable: nothing sent',
    fr: 'Meta est momentanément indisponible : rien envoyé',
    de: 'Meta ist vorübergehend nicht verfügbar: nichts gesendet',
    es: 'Meta no está disponible por el momento: no se envió nada',
  },
  [ERROR_KINDS.UNREACHABLE]: {
    en: 'Meta unreachable: nothing sent',
    fr: 'Meta injoignable : rien envoyé',
    de: 'Meta nicht erreichbar: nichts gesendet',
    es: 'Meta inaccesible: no se envió nada',
  },
  [ERROR_KINDS.UNCERTAIN]: {
    en: 'no answer from Meta: the message may have gone, not sent again',
    fr: "pas de réponse de Meta : le message est peut-être parti, il n'est pas renvoyé",
    de: 'keine Antwort von Meta: Die Nachricht ist vielleicht raus, sie wird nicht erneut gesendet',
    es: 'sin respuesta de Meta: puede que el mensaje haya salido, no se reenvía',
  },
  [ERROR_KINDS.PARTIAL]: {
    en: 'Meta too slow: the text went, the image did not',
    fr: "Meta trop lent : le texte est parti, pas l'image",
    de: 'Meta zu langsam: Der Text ging raus, das Bild nicht',
    es: 'Meta demasiado lento: el texto salió, la imagen no',
  },
};

// Reports of the scene action (failures), the "Check" action and the widget button.
export const REPORT_TEXT = {
  en: {
    failed: (error) => `Not sent: ${error}.`,
    checked: (page) => `Token accepted for the page "${page}".`,
    people: (list) => `Latest people who wrote to the page (name = PSID): ${list}.`,
    nobody: 'Nobody wrote to the page yet: a person must write to it first.',
    noConversations: (error) => `Conversations not listed: ${error}.`,
    recipients: (list) => `Recipients: ${list}.`,
    noRecipient: 'No recipient in the list yet.',
    within: 'conversation active in the last 24 h',
    outside: 'no activity in 24 h, window closed',
    unseen: 'not among the latest conversations',
    checkFailed: (error) => `Check failed: ${error}.`,
    ignored: (names) => `Entries ignored (unreadable or repeated): ${names}.`,
  },
  fr: {
    failed: (error) => `Non envoyé : ${error}.`,
    checked: (page) => `Jeton accepté pour la page « ${page} ».`,
    people: (list) => `Dernières personnes qui ont écrit à la page (nom = PSID) : ${list}.`,
    nobody: "Personne n'a encore écrit à la page : une personne doit lui écrire d'abord.",
    noConversations: (error) => `Conversations non listées : ${error}.`,
    recipients: (list) => `Destinataires : ${list}.`,
    noRecipient: 'Aucun destinataire dans la liste pour l’instant.',
    within: 'conversation active ces dernières 24 h',
    outside: 'aucune activité en 24 h, fenêtre fermée',
    unseen: 'absent des dernières conversations',
    checkFailed: (error) => `Vérification impossible : ${error}.`,
    ignored: (names) => `Entrées ignorées (illisibles ou en double) : ${names}.`,
  },
  de: {
    failed: (error) => `Nicht gesendet: ${error}.`,
    checked: (page) => `Token für die Seite „${page}“ akzeptiert.`,
    people: (list) => `Letzte Personen, die der Seite geschrieben haben (Name = PSID): ${list}.`,
    nobody: 'Noch niemand hat der Seite geschrieben: Eine Person muss ihr zuerst schreiben.',
    noConversations: (error) => `Unterhaltungen nicht aufgelistet: ${error}.`,
    recipients: (list) => `Empfänger: ${list}.`,
    noRecipient: 'Noch kein Empfänger in der Liste.',
    within: 'Unterhaltung in den letzten 24 h aktiv',
    outside: 'keine Aktivität in 24 h, Fenster zu',
    unseen: 'nicht unter den letzten Unterhaltungen',
    checkFailed: (error) => `Prüfung fehlgeschlagen: ${error}.`,
    ignored: (names) => `Ignorierte Einträge (unlesbar oder doppelt): ${names}.`,
  },
  es: {
    failed: (error) => `No enviado: ${error}.`,
    checked: (page) => `Token aceptado para la página «${page}».`,
    people: (list) => `Últimas personas que escribieron a la página (nombre = PSID): ${list}.`,
    nobody: 'Nadie ha escrito todavía a la página: una persona debe escribirle primero.',
    noConversations: (error) => `Conversaciones no listadas: ${error}.`,
    recipients: (list) => `Destinatarios: ${list}.`,
    noRecipient: 'Todavía no hay ningún destinatario en la lista.',
    within: 'conversación activa en las últimas 24 h',
    outside: 'sin actividad en 24 h, ventana cerrada',
    unseen: 'no figura en las últimas conversaciones',
    checkFailed: (error) => `Comprobación fallida: ${error}.`,
    ignored: (names) => `Entradas ignoradas (ilegibles o repetidas): ${names}.`,
  },
};

/** The explanation of an error, in one language (an unknown error: its own message). */
export function errorText(error, language) {
  const table = ERROR_TEXT[error?.kind];
  if (!table) {
    return String(error?.message ?? error);
  }
  const detail = error.detail || '?';
  return pick(table, language).replace('%s', () => detail);
}

/** The explanation in the four languages: the connection status, an action failure. */
export const errorTexts = (error) =>
  Object.fromEntries(Object.keys(REPORT_TEXT).map((lang) => [lang, errorText(error, lang)]));
