# Facebook Messenger for Gladys Assistant

An external integration for [Gladys Assistant](https://gladysassistant.com)
that sends Messenger messages in the name of **your Facebook page**, with the
official [Send API](https://developers.facebook.com/docs/messenger-platform/send-messages)
of Meta: a scene, or a message of Gladys, reaches a person who wrote to the
page, as a text, an image by URL, or a camera image.

> **Developed without the hardware: feedback welcome.** The integration was
> tested against the real servers of Meta (an invalid token), but without a
> real Facebook page nor a real Gladys: a successful delivery was only tested
> against a simulated Graph API built from the Messenger Platform
> documentation. Please report what works and what does not in the
> [issues](https://github.com/guim31/gladys-facebook-messenger/issues) or on the
> [Gladys forum](https://community.gladysassistant.com).

## Features

- **Scene action** _Send a Messenger message_: a text (2000 characters) and/or
  an image address to a named recipient of the configuration or a PSID, with
  an optional message tag (`CONFIRMED_EVENT_UPDATE`, `ACCOUNT_UPDATE`,
  `POST_PURCHASE_UPDATE`) for the uses Meta allows outside the 24-hour window.
- **Gladys messages** (scenes "Send a message", answers of Gladys, system
  messages, camera images) forwarded to the recipient each user picks in
  "My account" (a send-only communication channel).
- **Check** action and widget button: the token is checked (`GET /me`), then
  the latest conversations of the page are listed with the PSID of each person
  and whether each recipient wrote in the last 24 hours. Nobody is messaged.
- **Readable errors** for the rules of Meta: outside the 24-hour window
  (10/2018278), person unavailable (551/1545041), unknown PSID (100/2018001),
  app in development mode (200/2018028), invalid token (190), user token
  instead of a page token, missing `pages_messaging`, rate limits (4, 32, 613,
  80006), page blocked (368).
- **Daily cap** over a sliding 24 hours, and the triggers _Messenger daily cap
  reached_ and _Messenger message not sent_ (filtered by reason, including
  "outside the 24-hour window", and by origin; variables `reason`, `origin`,
  `recipient`, `error`).
- **Dashboard widget**: token state (the page named), messages sent in 24 h
  against the cap, last one, last failure (the person named), check button.
- Documentation in English, French, German and Spanish
  ([docs/](docs/en.md)).

## Requirements

- Gladys Assistant 5.2.0 or later, with Internet access.
- A Facebook page, a Meta app of type Business with the Messenger product, and
  the page access token generated in its Messenger settings
  (`pages_messaging`). In development mode, the recipients must have a role in
  the app (Testers); no App Review is needed for that.
- Each recipient must have written to the page: Messenger gives them a PSID,
  and the page may answer them for 24 hours after each of their messages.

## Installation

In Gladys: **Integrations → Install from GitHub**, address
`https://github.com/guim31/gladys-facebook-messenger`. Then paste the page
access token, run **Check the token and list the conversations** to get the
PSIDs, and fill in the recipients. Each user picks their own recipient in
"My account" to receive the Gladys messages. Step by step:
[docs/en.md](docs/en.md).

## How it works

- **Graph API `v24.0`**, pinned (Meta keeps a version two years at least). The
  token goes in the `Authorization: Bearer` header, never in a URL.
- **Send**: `POST /{page-id | me}/messages` with `messaging_type: UPDATE`, or
  `MESSAGE_TAG` and a tag. A camera image of a Gladys message is uploaded as
  `multipart/form-data` (`filedata`) after the text, once Gladys has its ack
  (it waits 5 s only).
- **Check**: `GET /me?fields=id,name,category` (a user token has no `category`:
  the error says so), then `GET /{page}/conversations?platform=messenger`.
- **Errors** are read from the Graph error codes and subcodes; a refused token
  or a missing permission turns the connection status red until Meta accepts
  a call again. A refusal Meta makes after accepting the token (outside the
  window, unknown PSID…) proves the token works; a rate limit or a 5xx proves
  nothing.
- **Never twice**: a request whose fate is unknown (no answer after the body
  left) is counted and not sent again; only a request that surely never left
  is retried once (never for a Gladys message).
- `/data/messenger-state.json` keeps the times of the last 24 hours (the cap),
  the last sending and the last failure. No token, PSID or text is stored.

## Checked for real, and what was not

- **Real Meta, without a page** (07/12/2026, also from the locked container):
  the Graph API answers `HTTP 401`, code `190` "Invalid OAuth access token -
  Cannot parse access token" to an invalid token, on `GET /me` and on
  `POST /me/messages`. Both answers are fixtures (`test/fixtures/graph/`), and
  the integration reports them as a refused token.
- **Simulated**: a successful send, the conversations, the 24-hour window, the
  tags, the upload and the documented error codes come from an in-memory Graph
  API applying the rules of the documentation (`test/helpers/fakeGraph.js`).
- **Not checked**: a real page, a real token, a message reaching Messenger, the
  exact wording of the errors Meta gives for a user token or an image it cannot
  download, a real Gladys.

## Limitations

- Sending only: receiving messages (the webhook of Meta) is out of scope, so
  Gladys cannot answer what is written to the page.
- The 24-hour rule of Meta: outside the window only tagged messages go, for
  the use of the tag. Gladys messages are never tagged.
- 2000 characters of text per message; the image of the scene action must be a
  public address (Meta downloads it).
- No device: Gladys gives communication integrations no Devices screen; the
  counters are on the widget.
- Messages go through Meta and are not end-to-end encrypted.

## Development

```bash
npm ci
npm run format:check
npm run lint
npm test
npx -y github:GladysAssistant/integration-store --skip-image-check .
```

The tests run against the fake Gladys of the SDK and the in-memory Graph API;
they never touch the network. See [CLAUDE.md](CLAUDE.md) for the project rules.

## Credits

- [Messenger Platform](https://developers.facebook.com/docs/messenger-platform)
  documentation (Meta): the Send API, the 24-hour rule, the message tags and
  the error codes. The cover shows the official Messenger logo
  ([Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Facebook_Messenger_logo_2020.svg),
  [Meta brand resources](https://about.meta.com/brand/resources/messenger/)).
- [Firebase Cloud Messaging for Gladys](https://github.com/guim31/gladys-firebase-messaging)
  and [Pushcut for Gladys](https://github.com/guim31/gladys-pushcut): the
  structure of this integration ("My account", cap, triggers, widget, `/data`
  store).
- The Messenger module of Gladys 3, by Souil59 (2018), no longer works; it
  showed the need. The Home Assistant `facebook` notify platform (Apache 2.0)
  uses the same Send API; no third-party code was copied.

## Disclaimer

This project is not affiliated with, endorsed or sponsored by Meta. Facebook
and Messenger are trademarks of Meta Platforms, Inc.
