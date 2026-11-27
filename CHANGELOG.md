# Changelog

## 0.3.0 — 2026-11-27

First public release. The unified plugin supports both Fear & Hunger and
Fear & Hunger 2: Termina; the game profile is chosen by `$dataSystem.gameTitle`.

### Added

- Co-op new game in Termina: every player creates their own character, plays
  their own prologue, and joins the host's world on the train.
- Guests can create a character with their own backstory at any time, not only
  at the start of a run.
- Character-select screen shows faces taken by other players; each player gets
  their own main character, soul, gender and prologue flags.
- Spectator mode: a player whose characters all died follows their partner and
  can rejoin when given a living character.
- Shared cutscenes: one player directs an event, the others watch a replay,
  including camera movement.
- Party menu (`F6`) for handing characters to other players.
- Item gifting between players (`F7`).
- Co-op status window (`F8`) with the player list, host IPs and connection
  controls.
- Seeded RNG and a per-turn input barrier for battles; the host re-sends a
  turn if it stalls.
- Windows installer and uninstaller that append the mod to `plugins.js`
  without replacing it (translations and other mods stay intact).

### Changed

- One `CoopMod.js` for both games (protocol 3).
- Per-player inventories, HUD pictures, stamina, readied weapon, radio static,
  fog and map sounds.

### Compatibility

- Tested on Steam versions: Fear & Hunger 1.4.1, Fear & Hunger 2: Termina
  1.9.1 (including the Russian translation of Termina).
- All players must use the same release; mismatched protocol versions are
  rejected on connect.

## 0.2 — internal build (October 2026)

- Termina support.
- Shared world, per-player characters and inventories, co-op battles,
  spectator mode.
- Superseded by 0.3.0; do not mix with it.

## 0.1 — internal build (October 2026)

- First co-op prototype for Fear & Hunger.
- Superseded by 0.3.0; do not mix with it.
