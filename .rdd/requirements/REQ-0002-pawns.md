# REQ-0002: Pawns

Pawns never promote. A pawn that reaches the far side counts as captured by the
opponent.

## Status

Approved by Smowheer on 2026-12-31

## Goal

[G-0001: Play tandem chess together in one room](../goals/G-0001-play-together.md)

## Acceptance criteria

- AC-1: A pawn that reaches the far side leaves the board at once, and no other piece replaces it.
- AC-2: That pawn goes to the opponent's teammate, like any captured piece.
- AC-3: A pawn can be placed on rows 2 to 7 only, counted from the player's own side.

## Verification

- AC-1: Test `removes a pawn that reaches the far side, along with what it captured` in [rules tests](../../tests/rules.test.ts)
- AC-2: Test `hands a pawn that reaches the far side to the opponent’s teammate` in [match tests](../../tests/match.test.ts)
- AC-3: Test `allows pawn drops on rows 2 to 7 only, also with check` in [rules tests](../../tests/rules.test.ts)
