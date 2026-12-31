# RDD artifacts

This directory is the source of truth for this repository's goals,
requirements, and significant architecture decisions. Keep artifacts specific
to this project; do not copy example artifacts from the RDD metamodel project.

## Layout

- `goals/`: desired outcomes and why they matter.
- `requirements/`: functional behavior and project constraints.
- `adrs/`: significant technical decisions and their trade-offs.
- `templates/`: starting formats for new artifacts.

## Conventions

[MODEL.md](MODEL.md) defines the artifact format, and [WORKFLOW.md](WORKFLOW.md)
how work moves from a request to a verified change. Update the index below when
adding an artifact, and keep language- or platform-specific practices in project
documentation.

## Goals

- [G-0001: Play tandem chess together in one room](goals/G-0001-play-together.md)

## Requirements

- [REQ-0001: Teams and captured pieces](requirements/REQ-0001-teams-and-captured-pieces.md)
- [REQ-0002: Pawns](requirements/REQ-0002-pawns.md)
- [REQ-0003: Checkmate and waiting for a piece](requirements/REQ-0003-checkmate-and-waiting.md)
- [REQ-0004: Clocks](requirements/REQ-0004-clocks.md)
- [REQ-0005: Resigning together](requirements/REQ-0005-resigning-together.md)
- [REQ-0006: Creating and joining a game](requirements/REQ-0006-creating-and-joining.md)
- [REQ-0007: Seats and bots](requirements/REQ-0007-seats-and-bots.md)
- [REQ-0008: A website without a server of its own](requirements/REQ-0008-website-without-server.md)

## ADRs

- [ADR-0001: Connect the devices directly, with the host in charge](adrs/ADR-0001-direct-connections.md)
- [ADR-0002: Fairy-Stockfish plays the bots, our own code decides the rules](adrs/ADR-0002-fairy-stockfish-bots.md)
