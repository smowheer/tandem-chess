# ADR-0002: Fairy-Stockfish plays the bots, our own code decides the rules

## Status

Accepted by Smowheer on 2026-12-31

## Context

Smowheer asked for the kind of engine that lichess uses for crazyhouse, because
it can handle placing pieces. The house rules differ from every variant the
engine knows: pawns vanish on the far side, and a player may wait for a piece
instead of being mated. Claude made the choices below while building the game.

## Decision

Run Fairy-Stockfish in the host's browser with a custom variant that is as close
to the house rules as its settings allow. The project's own rules code alone
decides which moves are legal and when a match ends; the engine only picks one of
the legal moves.

## Consequences

- The bots understand placed pieces and need no server.
- During its search the engine sees a pawn stay on the last row, so it can
  misjudge such positions. Moves that only give a pawn away there are left out
  while there are others.
- The engine needs browser threads, which need headers that GitHub Pages cannot
  send. A service worker adds them, which takes one reload on a first visit.
- Where the engine cannot run, a simpler built-in bot plays.
- Fairy-Stockfish is under the GPL-3.0. It stays a separate program, and its
  licence is published with it.

## Alternatives considered

- Only the built-in bot would avoid threads and the service worker, but it plays
  much more weakly.
- Leaving the rules to the engine would mean less code, but it cannot express
  the house rules for pawns.

## Related artifacts

- [REQ-0002: Pawns](../requirements/REQ-0002-pawns.md)
- [REQ-0003: Checkmate and waiting for a piece](../requirements/REQ-0003-checkmate-and-waiting.md)
- [REQ-0007: Seats and bots](../requirements/REQ-0007-seats-and-bots.md)
