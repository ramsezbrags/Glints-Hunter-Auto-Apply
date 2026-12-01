# Glints-Hunter-Auto-Apply

Fast, lightweight job-application automation for Glints. Runs directly over HTTP/GraphQL without Puppeteer, Playwright, or browser overhead&mdash;available as a Warm Vanilla desktop app or terminal CLI.

[![Release](https://img.shields.io/github/v/release/ramsezbrags/Glints-Hunter-Auto-Apply?label=release&color=4A6B53&style=flat-square)](https://github.com/ramsezbrags/Glints-Hunter-Auto-Apply/releases/latest)
[![Stars](https://img.shields.io/github/stars/ramsezbrags/Glints-Hunter-Auto-Apply?style=flat-square)](https://github.com/ramsezbrags/Glints-Hunter-Auto-Apply/stargazers)
[![Forks](https://img.shields.io/github/forks/ramsezbrags/Glints-Hunter-Auto-Apply?style=flat-square)](https://github.com/ramsezbrags/Glints-Hunter-Auto-Apply/network/members)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20Linux-A67B5B?style=flat-square)](https://github.com/ramsezbrags/Glints-Hunter-Auto-Apply/releases/latest)
[![Node.js](https://img.shields.io/badge/node-%3E%3D18.17-4A6B53?style=flat-square)](https://nodejs.org/)

> Report bugs or request features at [GitHub Issues](https://github.com/ramsezbrags/Glints-Hunter-Auto-Apply/issues).  
> Build by [Riyamasey1905](https://github.com/ramsezbrags) | Based on upstream work by [ReverserID](https://github.com/ReverserID/Glints-Bot-Apply).

---

## Download

| Platform | Package / Format | Description | Download |
| :--- | :--- | :--- | :---: |
| **Windows (x64)** | Portable (`.exe`) | **Recommended.** Single executable; double-click to run without installing. | [Download](https://github.com/ramsezbrags/Glints-Hunter-Auto-Apply/releases/latest) |
| **Windows (x64)** | Installer (`Setup .exe`) | Per-user NSIS setup wizard with Start Menu and Desktop shortcuts. | [Download](https://github.com/ramsezbrags/Glints-Hunter-Auto-Apply/releases/latest) |
| **Linux (x64)** | `AppImage` | Portable Linux x64 binary (`chmod +x` and run). | [Download](https://github.com/ramsezbrags/Glints-Hunter-Auto-Apply/releases/latest) |
| **Linux (x64)** | `.deb` / `.rpm` | Native packages for Debian/Ubuntu and Fedora/RHEL. | [Download](https://github.com/ramsezbrags/Glints-Hunter-Auto-Apply/releases/latest) |

> [!TIP]
> **Local-only data:** Portable Windows runs store settings, session tokens, and history in `Glints-Hunter-Auto-Apply_Data/` beside the executable (falling back to `%APPDATA%` if the folder is read-only). Credentials stay on your machine and are sent only to Glints API endpoints.

---

## CLI Commands

| Command | Description |
| :--- | :--- |
| `me` | Verify login and print your Glints candidate profile. |
| `feed` | List jobs from your For-You feed (`-p <page>`, `-s <size>`). |
| `keywords` | Preview include-keywords derived from your profile experience and skills. |
| `apply` | Run a single scan-and-apply pass with the terminal UI (`--dry-run`, `--apply-all`, `--no-tui`). |
| `auto` | Continuous loop with cooldowns, midnight daily-cap resume, and error backoff. |
| `cron` | Run on the cron schedule in `config.json` (`--once` for a single run). |
| `history` | Show recent local applications and remaining daily quota (`-n <limit>`). |
| `reset-day` | Clear today's local application entries to reset the daily counter. |
| `config` | Print the resolved configuration. |

---

## Installation & Usage

> [!IMPORTANT]
> - **Upload a CV first:** Your Glints account must already have a resume uploaded in Glints before applying.
> - **Windows SmartScreen:** Release binaries are currently unsigned. On SmartScreen prompts, click **More info** -> **Run anyway**, or verify against `SHA256SUMS.txt`.
> - **Dry-Run default:** The desktop app starts with **Simulation Mode (Dry-Run)** enabled so no real applications are sent until you turn it off.

### Windows (PowerShell Launcher)

```powershell
.\scripts\glints-hunter.ps1 install
.\scripts\glints-hunter.ps1 run
.\scripts\glints-hunter.ps1 status
.\scripts\glints-hunter.ps1 doctor
.\scripts\glints-hunter.ps1 reset -Confirm
```

### Linux (Terminal Installer)

```bash
chmod +x scripts/install.sh
./scripts/install.sh          # User-level AppImage (~/.local/bin/glints-hunter)
./scripts/install.sh system   # System-wide .deb or .rpm (prompts for sudo)
```

### GitHub Packages (CLI)

```bash
npm i -g @ramsezbrags/glints-hunter-auto-apply --registry=https://npm.pkg.github.com
glints me
```

### Run from Source

```bash
git clone https://github.com/ramsezbrags/Glints-Hunter-Auto-Apply.git
cd Glints-Hunter-Auto-Apply
npm install

# Launch Desktop App
npm run gui

# Or run CLI (copy .env.example to .env and config.example.json to config.json first)
npx tsx src/cli.ts me
npx tsx src/cli.ts apply --dry-run
npx tsx src/cli.ts auto
```

---

## FAQ & Troubleshooting

### `401 Unauthorized` / Session Expired
Re-enter your email and password in **Glints Account** and click **Save & Connect**. In CLI mode, check `.env` and delete `.glints/session.json` to force a fresh login.

### `Daily Cap Reached`
The engine stops once local history reaches `limits.maxAppliesPerDay` for today in `cron.timezone`. Raise the limit in **Filters & Limits**, or run `npx tsx src/cli.ts reset-day`.

### `SmartScreen` Warning on Windows
Verify the executable hash against `SHA256SUMS.txt` on the release page:

```powershell
Get-FileHash .\Glints-Hunter-Auto-Apply-Portable-Windows-x64.exe -Algorithm SHA256
```

### `missing-answers` Skipped Jobs
Some jobs require one-tap profile answers not yet filled in your Glints profile or `answers` (`config.json`). Complete those profile fields in Glints or add the question keys to `config.json`.

---

## Credits & Contributors

- **Original Core Engine / Upstream:** [ReverserID/Glints-Bot-Apply](https://github.com/ReverserID/Glints-Bot-Apply) &mdash; original Glints API client, auto-apply engine, and CLI/TUI foundation.
- **Extended Development, Warm Vanilla Desktop GUI & Multi-Platform Packaging:** [Riyamasey1905 (ramsezbrags)](https://github.com/ramsezbrags/Glints-Hunter-Auto-Apply) &mdash; Electron desktop app, Warm Vanilla UI, portable/installer packaging, and automated Windows/Linux releases.