# REQ-0006: Creating and joining a game

One player, the host, creates a game on the website and shows a QR code. The
others scan it to join.

## Status

Approved by Smowheer on 2026-12-31

## Goal

[G-0001: Play tandem chess together in one room](../goals/G-0001-play-together.md)

## Acceptance criteria

- AC-1: The host sets how many people play, and nobody beyond that number can join.
- AC-2: The host gets a QR code, and a player who scans it on the website joins that game.
- AC-3: Opening the link in the QR code, as a phone's camera app does, leads to the same game.
- AC-4: People can join and play a whole match on real phones, both iPhone and Android.

## Assumptions

- A six-character code and a link to share are offered as well, for devices
  without a usable camera. Claude added both.

## Verification

- AC-1: Test `admits as many people as configured and makes the first two a team` in [room tests](../../tests/room.test.ts)
- AC-2: Test `Ben scans the QR code with the website’s own scanner` in [browser test](../../tests/e2e.mjs)
- AC-3: Test `Cleo opens the link from the QR code` in [browser test](../../tests/e2e.mjs)
- AC-4: Unverified: so far only tried in desktop Chromium with a simulated camera; no real phone and no Safari.
