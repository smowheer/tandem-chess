# ADR-0001: Connect the devices directly, with the host in charge

## Status

Accepted by Smowheer on 2026-12-31

## Context

GitHub Pages delivers files but cannot pass moves between players. The game is
meant for people in the same room. Claude explained both options below to
Smowheer, who chose direct connections "for now". The wording of this record is
Claude's.

## Decision

The browsers connect to each other directly over WebRTC. The host's browser holds
the one true state of the match: it checks every move and runs the clocks. The
free public PeerJS service is used only for the devices to find each other.

## Consequences

- It is free, and there is no account or server to look after.
- The host's page has to stay open. If the host closes it or locks the device,
  the match stalls. Claude added that this costs nobody any time on the clock,
  and that the match goes on after a reload.
- Joining depends on a public service that this project does not control. The
  address of another PeerServer can be given with `?peer=host:port`.
- On some mobile or company networks a player may fail to connect. Being on the
  same Wi-Fi usually works best.
- The players have to trust the host's device, which is fine among friends.

## Alternatives considered

- A small online server would be more reliable and would survive the host leaving.
  It needs an account with a hosting provider, has to be kept running, and could
  cost money. The game can move to one later.

## Related artifacts

- [REQ-0006: Creating and joining a game](../requirements/REQ-0006-creating-and-joining.md)
- [REQ-0008: A website without a server of its own](../requirements/REQ-0008-website-without-server.md)
