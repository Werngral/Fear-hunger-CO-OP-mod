# Co-op for Fear & Hunger and Fear & Hunger 2: Termina

[Русская версия](README.md)

Network co-op for **Fear & Hunger** and **Fear & Hunger 2: Termina**.
One plugin, one shared world, every player has their own character and
inventory, and battles are played together.

> Unofficial mod. Every player needs their own legitimate copy of the game.

> The in-game co-op menu and messages are currently in Russian. This page
> translates every label you need; the game itself can stay in English.

## Features

- **Shared world.** Doors, levers, chests, story flags, time of day, hunger,
  wounds and character fates are shared. The host is authoritative.
- **Your own character.** Everyone plays their own hero and sees the others
  on the map. In Termina you can **create a character with your own
  backstory** and play your own prologue separately before joining the
  host's world.
- **Co-op battles.** When one player enters a battle, everyone is pulled into
  the same battle, even from another map. Each player controls their own
  characters; the turn starts once everyone has chosen.
- **Personal inventory.** Items, weapons, ammo and gold are per player.
  Give an item to a partner with **F7**.
- **Character hand-off.** Party menu on **F6**: give your character to another
  player or take a free one.
- **Shared cutscenes.** A story scene is directed by one player and shown to
  the others.
- **Spectator mode.** If all of a player's characters die, they don't get
  "Game Over" — they follow their partner and can rejoin when someone hands
  them a living character.
- **Up to 8 players in Termina and 4 in Fear & Hunger**, one per playable
  character. Extra players can join as spectators.

## Download and install

1. Open the [latest release](../../releases/latest) and download
   `fh-coop-v0.3.0.zip`.
2. Extract the archive **anywhere** — it does not have to be inside the game
   folder.
3. Run **`Install-CoopMod.bat`**.
4. Pick the detected game installation, or paste the folder that contains
   `Game.exe`.
5. Start the game. A **«Кооператив»** (Co-op) entry appears in the main menu.

**Every player installs the mod** — host and guests. Everyone must use the
same mod version: compatibility (the protocol version) is checked when
connecting.

The installer:

- **appends** the mod to `www/js/plugins.js` instead of replacing the file,
  so translations and other mods stay intact;
- backs up `plugins.js.bak_coop` and any previous `CoopMod.js`;
- supports both Fear & Hunger and Termina, including a Russian-translated
  copy of the game.

A `.sha256` file is published next to the archive if you want to verify it.
If Windows warns about running the script, allow it: the installer only copies
`CoopMod.js` and edits `plugins.js`.

If a game or translation update removes the «Кооператив» entry, just run
`Install-CoopMod.bat` again.

<details>
<summary>Manual installation</summary>

1. Copy `CoopMod.js` to `<game folder>\www\js\plugins\`.
2. Open `<game folder>\www\js\plugins.js` and add this line before the final
   `];` (keep the comma after the previous plugin):

   ```js
   {"name":"CoopMod","status":true,"description":"Кооператив","parameters":{"Port":"7777"}}
   ```

3. Save the file as UTF-8 without BOM.
4. Start the game.

</details>

## Requirements

- **Windows** (the mod uses NW.js networking from the Steam release).
- **Steam versions**, tested on Fear & Hunger 1.4.1 and Fear & Hunger 2:
  Termina 1.9.1. A game update may require a mod update; other RPG Maker MV
  builds are untested.
- **Fear & Hunger** is supported by the same file but has had less testing
  than Termina. Please report issues with a log.
- **The same mod version** for everyone.
- A stable connection between players. The easiest option is a virtual LAN
  (Radmin VPN, ZeroTier or Tailscale).

## Networking

Players connect directly over TCP. The host only needs to expose one port
(default **7777**).

### Radmin VPN (recommended)

1. Everyone installs free [Radmin VPN](https://www.radmin-vpn.com/).
2. The host creates a network: "Network" → "Create network".
3. The others join it: "Network" → "Join network".
4. The host's IP looks like `26.x.x.x`. It is shown in Radmin VPN and in the
   co-op window (F8) after the server starts.

### Other options

- **Same household / router** — no VPN needed, use the host's LAN IP
  (`192.168.x.x`).
- **ZeroTier or Tailscale** — work like Radmin VPN.
- **Port forwarding** — possible but not recommended: the connection is
  unencrypted and has no password. Don't expose the port to the internet
  unless you know what you're doing.

On the first server start Windows asks for firewall permission — **allow**
access on private networks, otherwise guests cannot connect.

## How to play

### Host

1. Main menu → **«Кооператив»** (Co-op), or press **F8**.
2. Enter your name and click **«Создать сервер»** (Create server). The default
   port is `7777`; you can change it, but guests must use the same one.
3. Close the window and start a new game or load a save.
4. Once you are on a map, guests can join.

### Guest

1. Main menu → **«Кооператив»** (Co-op), or **F8**. You can only connect from
   the **main menu**.
2. Enter your name, the host's IP and port, and click **«Подключиться»**
   (Connect).
3. Choose how to play:
   - **«Создать персонажа (своя предыстория)»** (Create a character) — Termina
     only. You play your own prologue offline, then join the host's world.
     Your character, inventory and important story flags carry over; the
     difficulty stays the host's.
   - **A free character** — an unclaimed hero, or one the host has already
     recruited (except the host's main character).
   - **«Только наблюдать»** (Spectate).
4. You appear next to the host.

In Termina you can start a co-op run from scratch: the host creates a
character, guests connect during the prologue and create theirs, and everyone
meets on the train. If the host starts a new game, connected players create
characters and play the prologue again.

Reconnecting with the same name restores your character and inventory (if the
character is alive).

### Keys

| Key | Action |
|---|---|
| **F8** | Co-op window: server, connection, status, player list, host IP |
| **F6** | Party menu: who controls which character, character hand-off |
| **F7** | Give an item to another player |

## Shared vs. personal

**Shared (host-authoritative):** story flags and world variables, doors,
levers, chests, time of day, hunger, wounds and states, NPCs, map events,
character fates.

**Personal:** inventory, ammo, sprint stamina, readied weapon, radio static
near enemies, fog, lighting, zoom and map sounds, UI and camera position.

**Saving.** Only the **host** can save and load. Saving, loading and starting
a new game are disabled for guests. Guests' inventories are stored in the
host's save.

## Battles

- When one player enters a battle, everyone is pulled into the same battle,
  even from another map. After the battle each player returns to their map.
- Each player chooses actions for their own characters. The turn starts once
  everyone has chosen: the top of the screen shows «Ждём: <name>…»
  ("Waiting for…"), and «Выбирает: <name>…» ("Choosing…") while someone is
  still picking. If a turn stalls because of the connection, the mod resends
  it automatically after a couple of seconds.
- In-battle choices (talk, intimidate, coin flip) are made by the player
  whose character is acting, or by the player who started the battle at the
  start of it.
- Items used in battle are spent by the acting player's character, and loot
  goes to them. The victory reward goes to the player who landed the last hit
  (or started the battle).
- Random rolls are synchronized, so hits and damage match on both machines.

## Party, death and spectating

**Party (F6).** A list of all party members with HP and owner. You can give
your character to another player. The host can reassign anyone. Recruited
companions belong to the player who recruited them.

**Death.** If all of a player's characters die, they enter **spectator mode**:
the camera follows their partner, including between maps. If they are given
a living character (F6), they reappear next to their partner. "Game Over"
only happens when everyone is dead (or the story says so).

## Limitations and tips

- **Don't minimize the game window.** A minimized game is paused, and your
  partner will wait for you, especially in battle.
- **Watch your hunger.** In Termina hunger is shared and fast: characters
  starve exactly like in single-player.
- Monsters chase the first player who entered the map. The second player is
  attacked if they run into them.
- Autorun cutscenes on a shared map are started by the first player who
  arrived; the others watch a replay.
- A partner's companions are not shown following them — only the partner
  themselves is visible.
- If the host loads another save or starts a new game, guests' worlds reload
  automatically.
- Rarely, battle numbers (e.g. HP) may differ for one turn. At the start of
  the next turn the host sends the correct state and everything lines up.
- There is no built-in chat — use voice chat (Discord, Steam Voice, etc.).
- The host needs a stable connection: they simulate the world and battles for
  everyone.

## Troubleshooting

- **No «Кооператив» entry in the menu.** The mod is not loaded — usually
  after a game or translation update. Run `Install-CoopMod.bat` again.
- **"No response from host" / connection error.** Make sure both players are
  in the same Radmin VPN network, the IP and port are correct, the host has
  started the server, and the firewall allows `Game.exe` on private networks.
- **«Хост ещё не в игре. Ждём…»** ("Host is not in the game yet, waiting…") —
  the host must load a save and get onto a map. The guest joins automatically.
- **«Хост занят. Ждём…»** ("Host is busy, waiting…") — the host is in a
  cutscene or battle. The mod will connect you when the world is free.
- **"Different mod versions"** — your `CoopMod.js` files differ. Install the
  same release for everyone.
- **"Host is running the other game"** — the host launched the other Fear &
  Hunger title. Co-op between F&H 1 and Termina is not possible.
- **Connection lost.** The guest returns to the main menu; connect again.
  The world's progress stays with the host.
- **Log.** Everything is written to `<game folder>\www\coop_log.txt`. If
  something breaks, keep this file from both the host and the guest and
  attach it to an issue.

## Uninstall

- **Mod only** (translations and other mods stay): run
  **`Uninstall-CoopMod.bat`** and pick the game. It removes the mod entry from
  `plugins.js` and deletes `CoopMod.js`.
- **Restore the game completely:** in Steam → right-click the game →
  Properties → Installed Files → "Verify integrity of game files". Steam will
  re-download the changed files.

## Security

- The connection is plain TCP, **unencrypted and without a password**. Anyone
  who knows the host's IP and port can connect and control their own
  characters.
- Play over Radmin VPN / ZeroTier / Tailscale and **do not forward the port
  to the internet**.
- Only connect to people you trust, and don't publish the server address.
- The mod only sends game state (world, characters, battles) between the
  players. The log is local. The host is authoritative: guests cannot save,
  load or start a new game.

## For developers

### How it works

`CoopMod.js` is a single RPG Maker MV plugin for NW.js. It contains two
profiles (`fh1` and `termina`); the profile is chosen from
`$dataSystem.gameTitle` and describes which switches, variables and common
events are world state and which belong to one player.

- **The host is authoritative.** On join, a guest receives a snapshot of the
  world (`DataManager.makeSaveContents`); afterwards the host sends changes:
  switches, variables, self-switches, actors, party, positions and map events.
- **Protocol:** newline-delimited JSON over TCP, `PROTOCOL = 3`. The protocol
  version and game are checked on connect.
- **Battles:** the host announces the battle, everyone submits actions, the
  host runs the turn; the RNG is seeded identically on both sides.
- **Cutscenes:** one player (the director) executes the event; the others
  receive a safe subset of commands to replay the visuals.
- **Per-player state** — inventory, HUD, camera, local switches and variables
  — is not synchronized. Guests' inventories are stored in the host's save.

### Repository layout

```
CoopMod.js                  — the mod itself (the only file installed into the game)
install/
  Install-CoopMod.bat       — installer (double-click)
  Install-CoopMod.ps1
  Uninstall-CoopMod.bat     — uninstaller
  Uninstall-CoopMod.ps1
  CoopMod-Common.ps1        — shared installer helpers
tools/
  build-release.ps1         — builds the GitHub release zip
README.md                   — Russian instructions
README.en.md                — this file
CHANGELOG.md                — version history
CONTRIBUTING.md             — how to help
LICENSE                     — MIT
```

### Building a release

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tools\build-release.ps1 -Version 0.3.0
```

This produces `dist/fh-coop-v0.3.0.zip` and prints its SHA-256. Attach the zip
to a GitHub release. It contains the mod, installers, both READMEs, the
license and the changelog.

### Compatibility

- The game is not included in this repository and is not redistributed.
- The mod does not replace `plugins.js`, so it works alongside the Russian
  Termina translation and other mods that don't override the same functions.
- Game updates can change switch and variable IDs. If something breaks after
  an update, a new profile is needed — please send the log and game version.

## Contributing

Issues and pull requests are welcome. For a bug report, include:

- game version (Steam → Properties → Updates) and mod version;
- what you did and what went wrong;
- `www/coop_log.txt` from both sides;
- whether you played over a VPN and on which port.

An English UI for the in-game co-op menu is not available yet; help with
localization is welcome.

## License and credits

The mod's code is licensed under the [MIT License](LICENSE).

Fear & Hunger and Fear & Hunger 2: Termina, their code, art, audio and
characters belong to their authors and rights holders. This repository is not
affiliated with the game's developers and does not contain game files. You
need a legitimate copy of the game to play.

The Russian Termina translation is not part of this repository; the mod is
compatible with it because the installer never replaces `plugins.js`.
