# Facebook Messenger

Sende Messenger-Nachrichten aus Gladys im Namen **deiner Facebook-Seite**, mit
der offiziellen Send API von Meta. Eine Szene sendet einer Person einen Text
und/oder ein Bild, und Gladys kann dir so auch ihre eigenen Nachrichten senden
(die Nachrichten deiner Szenen, ihre Antworten, ihre Systemnachrichten,
Kamerabilder).

> **Ohne die Hardware entwickelt: Feedback willkommen.** Diese Integration
> wurde gegen die echten Server von Meta getestet (ungültiges Token, Antwort
> aufgezeichnet), aber ohne echte Facebook-Seite: Das erfolgreiche Senden wurde
> gegen eine simulierte Graph API nach der Dokumentation der Messenger
> Platform getestet. Wenn etwas nicht wie beschrieben funktioniert, sag es im
> [Gladys-Forum](https://community.gladysassistant.com) oder in den
> [Issues](https://github.com/guim31/gladys-facebook-messenger/issues).

## Was du brauchst

- Gladys Assistant 5.2.0 oder neuer, mit Internetzugang.
- Eine **Facebook-Seite**, die du verwaltest (eine Seite, nicht dein
  persönliches Profil: Messenger-Bots sprechen für eine Seite).
- Eine **Meta-App** mit dem Produkt **Messenger**: auf
  [developers.facebook.com/apps](https://developers.facebook.com/apps/)
  **App erstellen**, Typ **Business**, dann **Messenger** hinzufügen. Unter
  **Messenger → Messenger-API-Einstellungen → Zugriffstokens generieren**
  verbindest du deine Seite und erzeugst ihr **Seiten-Zugriffstoken** (es trägt
  die Berechtigung `pages_messaging`).
- Solange die App im **Entwicklungsmodus** ist, stellt Messenger Nachrichten
  nur Personen zu, die eine Rolle in der App haben: Füge die Mitglieder deines
  Haushalts als **Tester** hinzu (**App-Rollen → Rollen**). Dafür ist keine
  App-Prüfung (App Review) nötig.
- Jede Person muss der Seite **einmal schreiben** (in Messenger nach der Seite
  suchen): Messenger gibt ihr dann eine **PSID**, die Nummer, die sie für diese
  Seite kennzeichnet.

## Einrichtung

Installiere die Integration über **Integrationen → Von GitHub installieren**
mit der Adresse `https://github.com/guim31/gladys-facebook-messenger` und fülle
dann ihre Konfiguration aus:

| Feld                 | Was eintragen                                                                                                   |
| -------------------- | --------------------------------------------------------------------------------------------------------------- |
| Seiten-Zugriffstoken | Das oben erzeugte Token der Seite (nicht dein Benutzertoken).                                                   |
| Seiten-ID            | Optional. Leer: die Seite des Tokens. Ausgefüllt: Die Integration prüft, dass das Token zu dieser Seite gehört. |
| Empfänger            | Kurze Namen für die PSIDs: `Alice = 1234567890123456; Bob = 6543210987654321`. Höchstens 20.                    |
| Tageslimit           | Die meisten Nachrichten in 24 Stunden (standardmäßig 100): schützt die Seite vor einer Szene in Endlosschleife. |
| Sprache              | Sprache der an die Auslöser übergebenen Fehler.                                                                 |

Sobald die Konfiguration gespeichert ist, fragt die Integration Meta, für wen
das Token spricht: Der Status der Integration wird mit dem Grund rot, wenn
Meta es ablehnt, und das Widget zeigt den Namen der Seite, wenn es akzeptiert
wird.

### Die PSIDs finden

Drücke **Token prüfen und Unterhaltungen auflisten**: Die Integration prüft
das Token und listet dann die letzten Personen mit ihrer PSID auf, die der
Seite geschrieben haben (`Alice Martin = 1234567890123456`), und für jeden
Empfänger der Liste, ob er in den letzten 24 Stunden geschrieben hat. Niemand
erhält eine Nachricht, nichts wird gezählt. Kopiere die PSIDs in das Feld
**Empfänger**.

## Was Gladys sendet

- **Deine Gladys-Nachrichten** (die Nachrichten deiner Szenen, die Antworten
  von Gladys, ihre Systemnachrichten): nur, wenn du in deinem Gladys-Profil im
  Messenger-Block von „Mein Konto“ **Mein Empfänger** ausfüllst: einen Namen
  aus der Empfängerliste oder deine PSID. Das Markdown wird zu einfachem Text;
  ein Text mit mehr als 2000 Zeichen (die Grenze von Messenger) wird mit „…“
  gekürzt. Ein Kamerabild folgt als Foto direkt nach dem Text.
- **Die Nachrichten der Szenenaktion.**

### Die 24-Stunden-Regel von Meta

Messenger ist kein freier Benachrichtigungskanal: Eine Seite darf einer Person
**nur innerhalb von 24 Stunden nach deren letzter Nachricht an die Seite**
schreiben. Außerhalb dieses Fensters lehnt Meta die Nachricht ab (Fehler 10,
Subcode 2018278), und die Integration sagt es: „Alice hat der Seite seit 24 h
nicht geschrieben“. Irgendetwas an die Seite zu schreiben (ein „Hallo“
reicht) öffnet ein neues 24-Stunden-Fenster.

Außerhalb des Fensters nimmt Meta nur Nachrichten mit einem **Nachrichten-Tag**
an, und nur für den Zweck dieses Tags: Update zu einem bestätigten Ereignis,
Konto-Update, Kauf-Update. Die Szenenaktion bietet diese drei Tags an; eine
Hausmeldung passt zu keinem davon, und ein Missbrauch kann die Seite von Meta
einschränken lassen. Gladys-Nachrichten tragen nie ein Tag.

## Dashboard

Das Widget **Facebook Messenger** zeigt, ob Meta das Token akzeptiert (den
Namen der Seite oder welche Einstellung fehlt), die in den letzten 24 Stunden
gesendeten Nachrichten gegenüber dem Tageslimit, die Uhrzeit der letzten, den
letzten Fehler (die Person wird genannt: „Außerhalb 24 h: Alice“) und einen
Knopf **Empfänger prüfen**, der die Prüfung oben startet. Die Fehlerzeile und
der Knopf lassen sich jeweils in den Einstellungen des Widgets ausblenden.

## Szenen

### Auslöser

- **Messenger-Nachricht nicht gesendet**: Eine Nachricht einer Szene oder von
  Gladys konnte nicht gesendet werden. Filter: der Grund (Konfiguration
  unvollständig, Seitentoken abgelehnt, außerhalb des 24-Stunden-Fensters,
  Empfänger abgelehnt, Nachricht abgelehnt, Tageslimit erreicht, zu viele
  Nachrichten für Meta, Meta nicht verfügbar, keine Antwort von Meta) und wer
  sie gesendet hat. Variablen: `reason`, `origin`, `recipient`, `error`.
  Höchstens einmal pro Grund alle 15 Minuten, damit eine Szene, die darauf
  antwortet, keine Schleife bildet.
- **Messenger-Tageslimit erreicht**: Die Nachrichten der letzten 24 Stunden
  haben das Limit der Konfiguration erreicht. Einmal, bis die Zahl wieder
  sinkt. Variable: `limit`.

### Aktionen

**Messenger-Nachricht senden**: der Empfänger (ein Name aus der Liste oder
eine PSID), der Text (höchstens 2000 Zeichen), ein Bild (die öffentliche
Adresse eines JPEG-, PNG- oder GIF-Bildes: Meta lädt es von seinen eigenen
Servern herunter, eine Adresse deines lokalen Netzes funktioniert also nicht)
und ein optionales Nachrichten-Tag (siehe die 24-Stunden-Regel). Variablen der
Szene sind erlaubt. Ein Fehler erscheint rot mit dem Grund; nur diese Aktion
schlägt fehl, der Rest der Szene läuft weiter.

### Szenenideen

- Wenn es klingelt, „Jemand an der Tür“ mit dem Bild des Kamera-Schnappschusses
  senden, der auf deinem Server veröffentlicht ist.
- Mit **Messenger-Nachricht nicht gesendet** und dem Grund „außerhalb des
  24-Stunden-Fensters“ dieselbe Meldung über einen anderen Kanal senden (SMS,
  Push).
- Jeden Morgen „Hallo“ an die Seite in Messenger schreiben: Die Meldungen des
  Tages können dich erreichen.

## Fehlerbehebung

- **„Meta lehnt das Seitentoken ab“**: Das Token wurde widerrufen (Passwort
  geändert, App von der Seite entfernt, Rolle auf der Seite verloren). Erzeuge
  ein neues in den Messenger-Einstellungen der App.
- **„Dieses Token ist ein Benutzertoken“**: Füge das Token der Seite ein, das
  unter **Messenger → Messenger-API-Einstellungen** erzeugt wird, nicht das des
  Graph-API-Explorers für dein Profil.
- **„Dem Token fehlt die Berechtigung pages_messaging“**: Erzeuge das Token in
  den Messenger-Einstellungen der App, die sie gewähren.
- **„… hat der Seite seit 24 h nicht geschrieben“**: siehe die
  24-Stunden-Regel oben.
- **„Die Meta-App ist im Entwicklungsmodus“**: Füge diese Person als Tester der
  App hinzu (sie nimmt die Einladung auf developers.facebook.com an), oder
  veröffentliche die App nach der Prüfung von `pages_messaging`.
- **„Messenger kennt niemanden mit der PSID von …“**: Eine PSID gehört zu einer
  einzigen Seite; kopiere sie erneut aus der Prüfung dieser Seite.
- **„… ist gerade nicht auf Messenger erreichbar“**: Die Person hat die Seite
  blockiert oder ihr Konto geschlossen.
- **„Keine Antwort von Meta“**: Die Anfrage ging raus, aber es kam keine
  Antwort zurück. Die Nachricht ist vielleicht angekommen und
  wird nicht erneut gesendet.

## Grenzen

- Nachrichten laufen über die Server von Meta: Internet ist nötig, und Meta
  liest sie wie jede Messenger-Nachricht. Sende darin keine Geheimnisse.
- Nur Senden: Der Empfang (ein Webhook von Meta an Gladys) wird nicht
  angeboten, Gladys kann also nicht beantworten, was du der Seite schreibst.
- Die 24-Stunden-Regel von Meta (oben). Meta begrenzt auch die Aufrufe einer
  Seite (etwa 200 pro Tag für jede Person, die sie erreichen kann) und lehnt
  Bursts ab: Die Integration sagt dann „Meta nimmt gerade keine weiteren
  Nachrichten an“.
- 2000 Zeichen Text pro Nachricht; das Bild der Szenenaktion muss eine
  öffentliche Adresse sein.
- Kein Gerät in Gladys: Gladys gibt Kommunikationsintegrationen keinen
  Geräte-Bildschirm. Die Nachrichten der letzten 24 Stunden, die letzte und der
  letzte Fehler stehen im Widget.
- Das alte Messenger-Modul von Gladys 3 (von Souil59, 2018) funktioniert nicht
  mehr; diese Integration ist neu, für die heutige Send API geschrieben.
- Nicht mit Meta verbunden. Facebook und Messenger sind Marken von Meta
  Platforms, Inc.
