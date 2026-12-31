# REQ-0005: Resigning together

A team can give up a match, but only if both teammates want to: one offers to
resign and the other confirms.

## Status

Approved by Smowheer on 2026-12-31

## Goal

[G-0001: Play tandem chess together in one room](../goals/G-0001-play-together.md)

## Acceptance criteria

- AC-1: One player alone cannot resign. The team loses once the teammate has confirmed too.
- AC-2: If the teammate is a bot, it confirms at once.

## Assumptions

- AC-2 was Claude's suggestion, and Smowheer approved it.
- The teammate can also decline, which withdraws the offer, and a bot never
  offers to resign. Claude added both.

## Verification

- AC-1: Test `resigns only when both teammates agree` in [match tests](../../tests/match.test.ts)
- AC-2: Test `has a bot agree to resign, but asks a human teammate` in [room tests](../../tests/room.test.ts)
