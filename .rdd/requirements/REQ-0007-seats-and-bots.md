# REQ-0007: Seats and bots

People choose where they sit, and bots play the seats that stay empty. The bots
use an engine that understands placing pieces, like the one lichess uses for
crazyhouse.

## Status

Proposed

## Goal

[G-0001: Play tandem chess together in one room](../goals/G-0001-play-together.md)

## Acceptance criteria

- AC-1: After joining, each person can take any free seat until the match starts.
- AC-2: When the match starts, bots play all empty seats.
- AC-3: The host sets the strength of the bots.
- AC-4: The engine plays whole matches by the house rules, including placing pieces.
- AC-5: In a browser that can run the engine, the bots use it from the first visit on.

## Assumptions

- Where a browser cannot run the engine, a simpler built-in bot plays instead, so
  that the game stays playable. Claude added this.
- There are four strengths: easy, medium, hard, and expert. Claude chose them.
- The host can let a bot take over for someone who lost the connection. Claude
  added this.

## Verification

- AC-1: Test `lets people change seats until the start, and bots play the empty ones` in [room tests](../../tests/room.test.ts)
- AC-2: Test `lets people change seats until the start, and bots play the empty ones` in [room tests](../../tests/room.test.ts)
- AC-3: Test `lets the host set the bot strength until the start` in [room tests](../../tests/room.test.ts)
- AC-4: Test `Fairy-Stockfish plays whole matches with legal moves only, and finds a mate by a drop` in [engine tests](../../tests/engine.test.ts)
- AC-5: Unverified: known failure. On about 1 in 10 simulated first visits the built-in bot played instead. Pull request 2 contains a fix.
