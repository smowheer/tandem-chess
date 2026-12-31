# REQ-0004: Clocks

Every match is played with time control. Time is part of the game: it also
decides positions in which a player waits for a piece.

## Status

Proposed

## Goal

[G-0001: Play tandem chess together in one room](../goals/G-0001-play-together.md)

## Acceptance criteria

- AC-1: Each of the four players has their own clock, and the two boards run independently of each other.
- AC-2: The default is 5 minutes per player, without extra time per move.
- AC-3: When one player's time runs out, their whole team loses.

## Assumptions

- The host may choose another time (3, 5, or 10 minutes, or 5 minutes plus 3
  seconds per move). Claude suggested that the time is adjustable and chose these
  options; Smowheer did not comment on it.

## Verification

- AC-1: Test `runs both clocks independently and adds the increment` in [match tests](../../tests/match.test.ts)
- AC-2: Test `gives everyone five minutes unless the host changes it` in [room tests](../../tests/room.test.ts)
- AC-3: Test `ends the match for the whole team on time` in [match tests](../../tests/match.test.ts)
