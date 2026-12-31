# REQ-0003: Checkmate and waiting for a piece

Checkmate on one board decides the match for both teams. Because a teammate can
still supply a piece, a player who cannot move is not always mated: they wait
while their clock runs. Nothing ends in a draw; otherwise the clocks decide.

## Status

Approved by Smowheer on 2026-12-31

## Goal

[G-0001: Play tandem chess together in one room](../goals/G-0001-play-together.md)

## Acceptance criteria

- AC-1: When a player is checkmated, the other team wins the match immediately, on both boards.
- AC-2: A check that no placed piece could block, and that no move answers, is checkmate.
- AC-3: If a placed piece could block the check but the player has none, the match goes on. The player's clock runs, and they can place a piece as soon as the teammate has captured a suitable one.
- AC-4: A player who is not in check but has no legal move waits in the same way. There is no stalemate.
- AC-5: Repeating moves is allowed any number of times and never ends the match.

## Verification

- AC-1: Test `ends the match on a checkmate that nothing can block` in [match tests](../../tests/match.test.ts)
- AC-2: Test `is mate when no drop could block` in [rules tests](../../tests/rules.test.ts)
- AC-3: Test `lets a player in a blockable check wait for a piece, on the clock` in [match tests](../../tests/match.test.ts)
- AC-4: Test `has no stalemate` in [rules tests](../../tests/rules.test.ts)
- AC-5: Test `allows repeating moves` in [match tests](../../tests/match.test.ts)
