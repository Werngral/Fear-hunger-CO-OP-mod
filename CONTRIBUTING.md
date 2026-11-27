# Contributing

Thanks for helping! Bug reports, fixes and compatibility notes are all
welcome.

## Reporting a bug

First check the troubleshooting section of [README.en.md](README.en.md) or
[README.md](README.md). Then open an issue with:

- game and version (Fear & Hunger / Termina, Steam version);
- mod version (the release tag or `vX.Y.Z` from `coop_log.txt`);
- Windows version;
- how you connected (Radmin VPN / ZeroTier / Tailscale / LAN, which port);
- what you did, what you expected, what happened;
- `www/coop_log.txt` from both the host and the guest;
- whether the game was vanilla or with a translation/other mods.

Logs make the difference between a guess and a fix. Please attach both sides.

## Pull requests

- The mod is intentionally a **single file**: `CoopMod.js`. Keep it that way
  so players can install it by copying one file.
- Match the existing style: 4-space indent, semicolons, `var`/`function`
  style, comments in English or Russian near the code they explain.
- Don't commit game files, translations, music, images or anything you don't
  have the rights to distribute.
- Keep changes backwards-compatible with the current protocol where possible.
  If you change `PROTOCOL`, bump it and describe the change in the PR.
- Test both profiles if you touch shared logic: Fear & Hunger and Termina.
  Test on a **copy** of the game folder, on a **non-default port**, and never
  connect to someone's live session.
- If you change UI text, keep the Russian labels consistent with the README
  (an English UI is a welcome future addition).

## Building a release

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tools\build-release.ps1 -Version 0.3.0
```

The script creates `dist/fh-coop-v0.3.0.zip` plus its SHA-256. Attach both to
the GitHub release.

## License

By contributing you agree that your changes are published under the
[MIT License](LICENSE).
