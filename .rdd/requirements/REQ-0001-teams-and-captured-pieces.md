# REQ-0001: Teams and captured pieces

Four players form two teams of two, playing on two boards. A captured piece goes
to the capturer's teammate, who can place it on their own board instead of
making a move.

## Status

Approved by Smowheer on 2026-12-31

## Goal

[G-0001: Play tandem chess together in one room](../goals/G-0001-play-together.md)

## Acceptance criteria

- AC-1: Each team plays white on one board and black on the other.
- AC-2: A captured piece goes to the capturer's teammate and to nobody else.
- AC-3: Instead of moving, a player can place a piece they were given on any empty square, except where [REQ-0002](REQ-0002-pawns.md) limits pawns.
- AC-4: A placed piece may give checkmate directly, and that ends the match.

## Verification

- AC-1: Test `pairs white on one board with black on the other` in [match tests](../../tests/match.test.ts)
- AC-2: Test `hands a captured piece to the teammate, who can drop it` in [match tests](../../tests/match.test.ts)
- AC-3: Test `agrees on every position of random games with drops` in [rules tests](../../tests/rules.test.ts)
- AC-4: Test `ends the match on a checkmate by a placed piece` in [match tests](../../tests/match.test.ts)
