# Tandem chess

A fun four-player chess variant (also known as bughouse), played in the browser at
<https://smowheer.github.io/tandem-chess/>. One player creates a game and shows a QR code, the
others scan it to join, and bots take the empty seats.

## Rules

- Two teams of two. Each team plays white on one board and black on the other.
- A captured piece goes to the capturer's teammate, who can place it on any empty square instead of
  moving, also with check or checkmate. Pawns can only be placed on rows 2 to 7.
- Pawns do not promote. A pawn that reaches the far side counts as captured by the opponent.
- Checkmate, or running out of time, on either board decides the game for the whole team.
- A check that a placed piece could still block is not mate: the player waits, on their clock, for a
  piece from the teammate. The same goes for a player without a legal move, so there is no stalemate.
  Repeating moves is allowed.
- A team resigns when both teammates agree. A bot always agrees.

The rules live in `src/game/rules.ts` and `src/game/match.ts`.

## How it works

- **No server.** The site is static. The host's browser runs the game, and the other browsers connect
  to it directly over WebRTC. Only for finding each other they use the free public
  [PeerJS](https://peerjs.com) service. The host's page has to stay open; after a reload it carries on.
- **Bots** are played by [Fairy-Stockfish](https://github.com/fairy-stockfish/Fairy-Stockfish), which
  knows how to place pieces, in the host's browser. It needs threads, so a small service worker adds the
  headers that GitHub Pages cannot send. Where that is not possible, a simple built-in bot steps in.

## Development

```sh
npm install
npm run dev        # local server
npm test           # rules, match, room and engine tests
npm run build      # the site, in dist/
npm run test:e2e   # plays a game across several browsers; needs Playwright with Chromium
```

Add `?peer=host:port` to the address to use your own
[PeerServer](https://github.com/peers/peerjs-server).

Goals, requirements and decisions live in [`.rdd/`](.rdd/README.md), following
[Requirements-Driven Development](https://github.com/smowheer/rdd-metamodel). `sh .rdd/check.sh` checks
them (needs Rust), and `sh .rdd/check.sh --status` lists what still needs a person.

Every push to `main` that passes the tests and this check is published by `.github/workflows/site.yml`.
This needs **Settings → Pages → Source** set to **GitHub Actions** once.

## Licences

The code is under the MIT licence. Fairy-Stockfish runs as a separate program next to it and is under
the GPL-3.0; its licence and authors are published in `engine/`, and its source is at
[fairy-stockfish.wasm](https://github.com/fairy-stockfish/fairy-stockfish.wasm). The pieces were drawn by
Colin M.L. Burnett (BSD licence).
