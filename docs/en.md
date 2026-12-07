# Facebook Messenger

Send Messenger messages from Gladys, in the name of **your Facebook page**,
with the official Send API of Meta. A scene sends a text and/or an image to a
person, and Gladys can send you its own messages (the messages of your scenes,
its answers, its system messages, camera images) this way.

> **Developed without the hardware: feedback welcome.** This integration was
> tested against the real servers of Meta (invalid token, answer recorded) but
> without a real Facebook page: the successful sending was tested against a
> simulated Graph API built from the Messenger Platform documentation. If
> something does not work as described, please say so on the
> [Gladys forum](https://community.gladysassistant.com) or in the
> [issues](https://github.com/guim31/gladys-facebook-messenger/issues).

## What you need

- Gladys Assistant 5.2.0 or later, with Internet access.
- A **Facebook page** you manage (a page, not your personal profile: Messenger
  bots speak for a page).
- A **Meta app** with the **Messenger** product: on
  [developers.facebook.com/apps](https://developers.facebook.com/apps/),
  **Create app**, type **Business**, then add **Messenger**. In **Messenger →
  Messenger API settings → Generate access tokens**, connect your page and
  generate its **page access token** (it carries the `pages_messaging`
  permission).
- While the app is in **development mode**, Messenger only delivers messages
  to the people who have a role in the app: add the members of your household
  as **Testers** (**App roles → Roles**). No App Review is needed for that.
- Each person must **write to the page once** (from Messenger, search the
  page): Messenger then gives them a **PSID**, the number that identifies them
  for this page.

## Set up

Install the integration from **Integrations → Install from GitHub** with the
address `https://github.com/guim31/gladys-facebook-messenger`, then fill in
its configuration:

| Field             | What to enter                                                                                             |
| ----------------- | --------------------------------------------------------------------------------------------------------- |
| Page access token | The token of the page generated above (not your user token).                                              |
| Page ID           | Optional. Empty: the page of the token. Filled in: the integration checks the token belongs to this page. |
| Recipients        | Short names for the PSIDs: `Alice = 1234567890123456; Bob = 6543210987654321`. 20 at most.                |
| Daily cap         | The most messages sent over 24 hours (100 by default): protects the page from a scene that loops.         |
| Language          | Language of the errors given to the triggers.                                                             |

As soon as the configuration is saved, the integration asks Meta who the token
speaks for: the status of the integration turns red with the reason if Meta
refuses it, and the widget shows the name of the page when it is accepted.

### Find the PSIDs

Press **Check the token and list the conversations**: the integration checks
the token, then lists the latest people who wrote to the page with their PSID
(`Alice Martin = 1234567890123456`), and for each recipient of the list
whether their conversation was active in the last 24 hours (activity of the
page counts too: only a message of the person opens the window). Nobody is messaged, nothing is
counted. Copy the PSIDs into the **Recipients** field.

## What Gladys sends

- **Your Gladys messages** (the messages of your scenes, the answers of Gladys,
  its system messages): only if you fill in **My recipient** in your Gladys
  profile, under the Messenger block of "My account": a name of the recipient
  list (set by the administrator). The Markdown is turned into plain text; a text longer
  than 2000 characters (the limit of Messenger) is cut with "…". A camera
  image follows as a picture, right after the text.
- **The messages of the scene action.**

### The 24-hour rule of Meta

Messenger is not a free notification channel: a page may message a person
**only within 24 hours after that person last wrote to the page**. Outside
that window Meta refuses the message (error 10, subcode 2018278), and the
integration says it: "Alice has not written to the page for 24 h". Writing
anything to the page (a "hi" is enough) opens a new 24-hour window.

Outside the window nothing goes: the message tags that once allowed it
(confirmed event, account and purchase updates) were retired by Meta in 2026.
Use the trigger **Messenger message not sent** with the reason "outside the
24-hour window" to send the alert by another channel.

## Dashboard

The **Facebook Messenger** widget shows whether Meta accepts the token (the
name of the page, or which setting is missing), the messages sent over the
last 24 hours against the daily cap, the time of the last one, the last
failure (the person is named: "Outside 24 h: Alice"), and a button
**Check recipients** running the check above. The failure row and the button
can each be hidden in the settings of the widget.

## Scenes

### Triggers

- **Messenger message not sent**: a message of a scene or of Gladys could not
  be sent. Filters: the reason (configuration incomplete, page token refused,
  outside the 24-hour window, recipient refused, message refused, daily cap
  reached, too many messages for Meta, Meta unavailable, no answer from Meta)
  and who sent it. Variables: `reason`, `origin`, `recipient`, `error`. At most
  once per reason every 15 minutes, so a scene answering it cannot loop.
- **Messenger daily cap reached**: the messages of the last 24 hours reached
  the cap of the configuration. Once, until the count drops below. Variable:
  `limit`.

### Actions

**Send a Messenger message**: the recipient (a name of the list, or a PSID),
the text (2000 characters at most), an image (the public address of a JPEG,
PNG or GIF image: Meta downloads it from its own servers, so an address of
your local network does not work). Variables of the scene are allowed. A failure shows in red with
the reason; only this action fails, the rest of the scene goes on.

### Scene ideas

- When the doorbell rings, send "Someone at the door" with the image of the
  camera snapshot published on your server.
- With **Messenger message not sent** and the reason "outside the 24-hour
  window", send the same alert by another channel (SMS, push).
- Each morning, write "hi" to the page from Messenger: the alerts of the day
  can reach you.

## Troubleshooting

- **"Meta refuses the page token"**: the token was revoked (password changed,
  app removed from the page, page role lost). Generate a new one in the
  Messenger settings of the app.
- **"This token is a user token"**: paste the token of the page, generated in
  **Messenger → Messenger API settings**, not the one of the Graph API
  Explorer for your profile.
- **"The token lacks the pages_messaging permission"**: generate the token from
  the Messenger settings of the app, which grant it.
- **"… has not written to the page for 24 h"**: see the 24-hour rule above.
- **"The Meta app is in development mode"**: add that person as a Tester of
  the app (they accept the invitation on developers.facebook.com), or publish
  the app after the App Review of `pages_messaging`.
- **"Messenger knows no one with the PSID of …"**: a PSID belongs to one page;
  copy it again from the check of this page.
- **"… is not available on Messenger right now"**: the person blocked the page,
  deleted the conversation settings or closed their account.
- **"No answer from Meta"**: the request left but no answer came back. The
  message may have arrived: it is not sent again.

## Limits

- Messages go through the servers of Meta: Internet is needed, and Meta reads
  them like any Messenger message. Do not send secrets in them.
- Sending only: receiving messages (a webhook of Meta to Gladys) is not
  offered, so Gladys cannot answer what you write to the page.
- The 24-hour rule of Meta (above). Meta also limits the calls of a page
  (about 200 per day for each person it can message) and refuses bursts: the
  integration then says "Meta refuses more messages for now".
- 2000 characters of text per message; the image of the scene action must be a
  public address.
- No device in Gladys: Gladys gives communication integrations no Devices
  screen. The messages of the last 24 hours, the last one and the last failure
  are on the widget.
- The old Messenger module of Gladys 3 (by Souil59, 2018) no longer works; this
  integration is a new one, written for the current Send API.
- Not affiliated with Meta. Facebook and Messenger are trademarks of Meta
  Platforms, Inc.
