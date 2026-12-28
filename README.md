# Glints-Hunter-Auto-Apply

[![release](https://img.shields.io/github/v/release/ramsezbrags/Glints-Hunter-Auto-Apply?label=release&color=4A6B53)](https://github.com/ramsezbrags/Glints-Hunter-Auto-Apply/releases/latest)
[![stars](https://img.shields.io/github/stars/ramsezbrags/Glints-Hunter-Auto-Apply?color=A67B5B)](https://github.com/ramsezbrags/Glints-Hunter-Auto-Apply/stargazers)
[![forks](https://img.shields.io/github/forks/ramsezbrags/Glints-Hunter-Auto-Apply?color=4E728E)](https://github.com/ramsezbrags/Glints-Hunter-Auto-Apply/network/members)
![platform](https://img.shields.io/badge/platform-Windows%20x64-C28A38)
![node](https://img.shields.io/badge/node-%3E%3D18.17-4A6B53)

Lightweight, local-first desktop and CLI client for Glints built with **Electron**, **TypeScript**, and **Node.js**. Communicates directly with Glints' REST and GraphQL APIs over HTTP without Puppeteer, Playwright, or headless browser overhead. Ships with **simulation mode (dry-run) enabled by default**, **local-only credential storage**, and **`HTTP 429` (`Retry-After`) cooldown controls**. Available as a **Warm Vanilla Desktop App (`.exe`)** or **Windows PowerShell CLI**.

> Report bugs or request features at [GitHub Issues](https://github.com/ramsezbrags/Glints-Hunter-Auto-Apply/issues).  
> Built by [M. Mabrur Riyamasey Mas'ud (ramsezbrags)](https://ramsezbrags.github.io/) | Upstream core engine by [ReverserID/Glints-Bot-Apply](https://github.com/ReverserID/Glints-Bot-Apply).

---

## App Preview & Live Demo

### Desktop Walkthrough (Dry-Run & Filters)
![Glints-Hunter Live Demo](assets/demo.gif)

### Desktop GUI & Real-Time Glints Sync

| Dashboard (Live Scan & Dry-Run) | Glints Account & Session Status |
| :---: | :---: |
| ![Dashboard](assets/dashboard.jpg) | ![Glints Account](assets/account.jpg) |

| Job Filters & Rate-Limit Controls | Synced Applications on Glints (Web) |
| :---: | :---: |
| ![Filters and Limits](assets/filters.jpg) | ![Glints Sync Web](assets/sync.jpg) |

| Real-Time Recruiter Chat Sync (Mobile) |
| :---: |
| <img src="assets/sync_mobile.jpg" alt="Glints Sync Mobile" width="360"> |

---

## Choose Your Installation Option

### Option 1: Download Desktop App (`.exe`) — Windows x64

| Package / Format | Description | Download |
| :--- | :--- | :--- |
| **Portable (`.exe`)** | **Recommended.** Single executable; double-click to run immediately without installation. | [Download Latest Release](https://github.com/ramsezbrags/Glints-Hunter-Auto-Apply/releases/latest) |
| **Installer (`Setup .exe`)** | Per-user NSIS setup wizard with Start Menu and Desktop shortcuts. | [Download Latest Release](https://github.com/ramsezbrags/Glints-Hunter-Auto-Apply/releases/latest) |

> [!TIP]
> **Local-only data storage:** Portable runs save settings, session tokens, and history inside `Glints-Hunter-Auto-Apply_Data/` next to the `.exe` (falling back to `%APPDATA%` if read-only). Credentials stay on your machine and are sent only to Glints API endpoints.

---

### Option 2: Install & Run via CLI (Windows PowerShell)

#### A. PowerShell Auto-Installer
```powershell
irm https://raw.githubusercontent.com/ramsezbrags/Glints-Hunter-Auto-Apply/main/scripts/glints-hunter.ps1 -OutFile glints-hunter.ps1
.\glints-hunter.ps1 install -Repo "ramsezbrags/Glints-Hunter-Auto-Apply"
.\glints-hunter.ps1 run
```

#### B. Run from Source (Git + Node.js >= 18.17)
```powershell
git clone https://github.com/ramsezbrags/Glints-Hunter-Auto-Apply.git
cd Glints-Hunter-Auto-Apply
npm install

# Copy sample config & credentials
copy .env.example .env
copy config.example.json config.json

# Run CLI commands
npx tsx src/cli.ts me
npx tsx src/cli.ts apply --dry-run
npx tsx src/cli.ts auto

# Or launch the Desktop GUI from source
npm run gui
```

---

## CLI Commands

| Command | Description |
| :--- | :--- |
| `me` | Verify login and print your current Glints candidate profile. |
| `feed` | Preview jobs from your For-You feed (`-p <page>`, `-s <size>`). |
| `keywords` | Preview include-keywords derived from your profile experience and skills. |
| `apply` | Run a single scan-and-apply pass with the terminal UI (`--dry-run`, `--apply-all`, `--no-tui`). |
| `auto` | Continuous loop with cooldowns, midnight daily-cap resume, and error backoff. |
| `cron` | Run on a cron schedule defined in `config.json` (`--once` for a single tick). |
| `history` | List recent local applications and remaining daily quota (`-n <limit>`). |
| `reset-day` | Clear today's local application entries to reset the local daily counter. |
| `config` | Print the resolved runtime configuration. |

---

## Usage Notes & Troubleshooting

* **Upload a CV first:** Your Glints account must already have a resume uploaded on Glints before applying.
* **Dry-Run default:** The desktop app starts with **Simulation Mode (Dry-Run)** enabled so no real applications are sent until you explicitly toggle it off.
* **`429 Too Many Requests`:** The engine caches active OAuth tokens and device IDs locally and respects `Retry-After` cooldowns automatically. If your IP is temporarily rate-limited on login, paste your bearer token in **Manual Access Token** under **Glints Account**.
* **`401 Unauthorized`:** Re-enter your email and password under **Glints Account** and click **Save & Connect**, or delete `.glints/session.json` in CLI mode to force a fresh login.
* **Windows SmartScreen:** Release binaries are unsigned. Click **More info → Run anyway**, or verify file integrity against `SHA256SUMS.txt` on the release page:
  ```powershell
  Get-FileHash .\Glints-Hunter-Auto-Apply-Portable-Windows-x64.exe -Algorithm SHA256
  ```

---

## Credits & Contributors

* **Original Core Engine / Upstream:** [ReverserID/Glints-Bot-Apply](https://github.com/ReverserID/Glints-Bot-Apply) — original Glints API client, engine, and CLI/TUI foundation.
* **Extended Development, Warm Vanilla Desktop GUI & Windows Packaging:** [ramsezbrags](https://github.com/ramsezbrags) — Electron desktop application, Warm Vanilla UI, session caching, and portable/installer Windows packaging.
