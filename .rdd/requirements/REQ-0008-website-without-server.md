# REQ-0008: A website without a server of its own

The game is a website on Smowheer's github.io. For now there is no game server
that Smowheer would have to set up, pay for, or keep running.

## Status

Approved by Smowheer on 2026-12-31

## Goal

[G-0001: Play tandem chess together in one room](../goals/G-0001-play-together.md)

## Acceptance criteria

- AC-1: The website is published on GitHub Pages from this repository.
- AC-2: A match between several devices works with nothing but the static website and a service through which the devices find each other.

## Verification

- AC-1: Test `actions/deploy-pages` in [site workflow](../../.github/workflows/site.yml)
- AC-2: Test `Host creates a game for three people` in [browser test](../../tests/e2e.mjs)
