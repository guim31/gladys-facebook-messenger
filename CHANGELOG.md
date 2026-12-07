# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.0.0] - 2026-12-07

### Added

- Messenger messages sent in the name of your Facebook page, with the Send API
  of Meta and a page access token (checked when the configuration is saved;
  the widget names the page).
- Scene action "Send a Messenger message": a text and/or an image by URL to a
  named recipient or a PSID.
- Gladys messages forwarded on Messenger to the recipient each user picks in
  "My account" among the names of the list (Markdown turned into plain text, long texts cut to 2000
  characters, camera images uploaded after the text).
- Action "Check the token and list the conversations" and a widget button: the
  latest people who wrote to the page with their PSID, and whether each
  recipient's conversation was active in the last 24 hours. Nobody is messaged.
- Readable errors for the rules of Meta: outside the 24-hour window, person
  unavailable, unknown PSID, app in development mode, user token instead of a
  page token, missing `pages_messaging` permission, rate limits.
- A daily cap over a sliding 24 hours, and the triggers "Messenger daily cap
  reached" and "Messenger message not sent" (filtered by reason, including
  outside the 24-hour window, and by origin).
- Dashboard widget "Facebook Messenger": token state, messages sent in 24 h
  against the cap, last message, last failure, check button.

[Unreleased]: https://github.com/guim31/gladys-facebook-messenger/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/guim31/gladys-facebook-messenger/releases/tag/v1.0.0
