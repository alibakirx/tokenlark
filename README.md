[![Tokenlark v0.4.0 — watch the launch demo](docs/cover.png)](#launch-demo)

# Tokenlark

See where your coding agents spend tokens and how much Antigravity quota you have left. Tokenlark runs locally on your computer in English or Turkish, with zero cloud sync, telemetry, or external CDNs.

[Launch demo](#launch-demo) · [Setup](#quick-start) · [Time ranges](#time-ranges) · [Local history & retention](#local-history-and-retention) · [Privacy & project identity](#privacy-and-project-identity) · [How counts work](#how-counts-work) · [Contributing](CONTRIBUTING.md)

## Launch demo

[![Animated Tokenlark v0.4.0 demo preview](docs/launch-preview.webp)](https://github.com/alibakirx/tokenlark/releases/download/v0.4.0/Tokenlark-v0.4.0-Launch-Vertical.mp4)

[**Download the full 32-second video (MP4)**](https://github.com/alibakirx/tokenlark/releases/download/v0.4.0/Tokenlark-v0.4.0-Launch-Vertical.mp4) · [v0.4.0 release](https://github.com/alibakirx/tokenlark/releases/tag/v0.4.0)

The preview shows synthetic data from the v0.4.0 dashboard.

![Desktop overview with millimeter graph paper timeline, SVG analog quota dial, and KPI cards (synthetic demo data)](docs/demo.png)

## Quick start

### Windows x64

[Download Tokenlark for Windows (v0.4.0)](https://github.com/alibakirx/tokenlark/releases/download/v0.4.0/Tokenlark-Windows-x64.exe) from [GitHub Releases](https://github.com/alibakirx/tokenlark/releases) and double-click the file. The portable app includes its runtime. No installer, administrator privileges, or separate Node.js installation are needed. This build is unsigned, so Windows may show a publisher warning. Compare its SHA-256 with the release checksums.

### Run with npx

With Node.js 20.18+ and npm, run the published release directly from GitHub in a terminal:

```sh
npx --package=https://github.com/alibakirx/tokenlark/releases/download/v0.4.0/tokenlark-0.4.0.tgz tokenlark
```

The dashboard opens in your default browser on `http://127.0.0.1:4317/`. If port 4317 is busy, Tokenlark automatically binds to a free local port and prints the URL. Keep the terminal open and press Ctrl+C to stop. Flags: `--demo`, `--local`, `--no-open`, `--version`, `--licenses`. On Windows PowerShell, use `npx.cmd`.

### Build from source

Install Node.js 20.18 or newer (22 recommended):

```sh
git clone https://github.com/alibakirx/tokenlark.git
cd tokenlark
npm ci
npm run build
npm start
```

On Windows PowerShell, use `npm.cmd` if script execution is restricted.

1. **Explore the sample report.** The first visit opens in Demo mode with synthetic data. Test **1h / 24h / Today / 7d / 1mo / All / Custom**, click a peak slice on the timeline to inspect records, or open **Share card** for a 1080×1350 PNG summary.
2. **Switch to your own data.** Select **Show my usage** (`Kullanımımı göster`) or open `/?mode=local`. Your original log files are never modified. The browser remembers your chosen mode. Reopen Demo mode anytime via **Settings → Open demo** (`Demoyu aç`) or `/?mode=demo`.
3. **Choose active tools.** Toggle **Codex**, **Claude**, and **Antigravity** independently. Selecting Antigravity alone focuses the dashboard on quota gauges and history without fabricating zero-token charts.
4. **Drill down and export.** Click any timeline slice, insight note, breakdown slice, or heatmap cell to jump straight into **Records** with matching filters, switch between **Events** and **Summary**, and download a filtered **CSV** covering every matching record.

## Time ranges

Tokenlark uses a single consistent report timestamp (`generatedAt`), stores event timestamps in UTC, and renders charts and tables in your local timezone.

| Range key | Label | Definition | Bucket granularity | Previous comparison |
| --- | --- | --- | --- | --- |
| `1h` | Last 1 hour | Rolling 60 minutes `[now - 60m, now]` | 5 minutes | Previous 60 minutes |
| `24h` | Last 24 hours | Rolling 24 hours `[now - 24h, now]` | 1 hour | Previous 24 hours |
| `today` | Today | Local midnight `00:00` to `now` | 1 hour | Same elapsed duration yesterday |
| `7d` | Last 1 week | Rolling 7 days (`168h`) | 1 day | Previous 7 days |
| `1mo` | Last 1 month | 1 calendar month back (month-end clamped, e.g. Mar 31 → Feb 28/29) | 1 day | Previous equal span |
| `all` | All time | Earliest accessible valid event to `now` | Adaptive (`1h` / `1d` / `7d` / `1mo`) | Hidden |
| `custom` | Custom range | User-selected start and end date/time | Adaptive | Previous equal span |

- **Missing data vs. measured zero:** Empty time buckets appear as visual gaps rather than false zeros. When historical coverage does not reach the previous period, Tokenlark shows **No comparison** instead of misleading growth percentages.
- **Legacy compatibility:** `GET /api/report?days=1|7&mode=local|demo` remains supported alongside `GET /api/report?mode=local&range=24h`. Duplicate or conflicting parameters return HTTP `400`.

## Antigravity quota & limits

![Antigravity analog quota dial, four model pool windows, and quota history with reset line (synthetic demo data)](docs/quota.png)

With the Antigravity CLI (`agy`) installed and signed in, select **Take first reading** / **Refresh quota** on Overview or Limits. This runs `agy usage --json` on demand and may contact Google. Demo mode never invokes the CLI.

- **Separate model groups and windows:** `Gemini Models` and `Claude and GPT models` each track separate **5-hour** and **Weekly** remaining percentages.
- **Persistent local quota history:** Successful checks save only `{ capturedAt, group, window, remaining, resetAt }` (never raw CLI output or top-level zero token counters). Quota resets appear as dotted vertical lines on the history chart; expired resets are clearly badged.
- **Failure safety:** If a refresh fails (`HTTP 503`), Tokenlark preserves the last verified reading with a **Stale data** badge rather than showing `0%`.
- **Separate export:** Account quotas are never split across projects or mixed into token CSVs. Export quota history separately via **Quota CSV** (`/api/export/quota.csv`).
- **Account scope notice:** `agy usage --json` does not return a stable account identifier. Use **Clear quota history** on the Limits page if you switch accounts.
- **Codex rate limits:** Displayed only when verified `rate_limits` fields exist in local Codex logs; Tokenlark never guesses subscription percentages from token totals.

## Records, CSV export & mobile

![Paginated Events & Summary record explorer with time-slice filter chips and CSV export (synthetic demo data)](docs/records.png)

- **Events vs. Summary:** **Events** displays every deduplicated usage event (preserving multiple events in the same minute) with Input, Output, Cache, and Total columns. Unknown component fields render as `—` (never `0`). **Summary** groups by local date, tool, project, and model.
- **Server-side pagination:** Choose `25`, `50`, or `100` rows per page without loading massive JSON payloads for All time.
- **Full filtered CSV:** Downloading CSV exports **all** matching filtered records (not only the current page) and neutralizes spreadsheet formula prefixes (`=`, `+`, `-`, `@`).

![Responsive mobile layout showing range selector, KPI cards, and bottom navigation (synthetic demo data)](docs/mobile.png)

## Local history and retention

Tokenlark maintains a versioned, atomically written local history file outside the application folder so previously measured data remains available after restarts:

- **Windows:** `%LOCALAPPDATA%\Tokenlark\history-v1.json`
- **macOS:** `~/Library/Application Support/Tokenlark/history-v1.json`
- **Linux:** `${XDG_DATA_HOME:-~/.local/share}/Tokenlark/history-v1.json` (override with `TOKENLARK_DATA_DIR`)

Only numeric token metrics, UTC timestamps, safe folder basenames, hashed project IDs, model names, deduplication hashes, and quota snapshots are persisted. Conversation content, full file paths, OS usernames, and credentials are never stored or sent to the browser.

- **Retention policy:** Defaults to **90 days**; configurable in **Settings** (`30 days`, `90 days`, `365 days`, `Forever`, or `Do not save`). Retention applies strictly to Tokenlark’s own copy — older records still present in `~/.codex` or `~/.claude` remain readable for **All time**.
- **Confirmed deletion:** **Settings → Clear history** requires explicit confirmation and removes only Tokenlark’s own history file. Source agent logs are never altered.

## Privacy and project identity

- **Real folder names without path leaks:** In Local mode, Tokenlark displays the full workspace folder name (for example `C:\Dev\Client A\Tokenlark Dashboard` → **Tokenlark Dashboard**). Parent directories are stripped and hashed into a stable opaque `projectId`.
- **Same-name folders stay distinct:** Two different paths sharing the same folder name (e.g. `C:\Work\api` and `/Users/dev/personal/api`) are never merged; each keeps its own ID and receives a short stable discriminator (`api (#...)`). You can assign local display labels on the **Projects** page.
- **Privacy mode (eye icon in the top bar):** Masks all real folder names, custom labels, saved filter names, search suggestions, charts, tooltips, API payloads, and CSV exports to deterministic aliases (`Project 01`, `Project 02`, ...).
- **Shareable weekly PNG card:** Generates a local `1080×1350` PNG with totals, 7-day bars, and tool split while keeping project names, paths, and account data hidden. Demo exports carry a `SAMPLE DATA` badge.

## How counts work

| Source | Default location | Accounting & boundaries |
| --- | --- | --- |
| **Codex** | `~/.codex/sessions` (`CODEX_HOME`) | Prefers `token_usage_record` by unique `response_id`; falls back to deduplicated `last_token_usage` in legacy-only sessions without double-counting `token_count` or adding cumulative `total_token_usage`. Source-reported `total_tokens` takes precedence; `cached_input_tokens` and `reasoning_output_tokens` are shown as subsets rather than added twice. |
| **Claude Code** | `~/.claude/projects` (`CLAUDE_CONFIG_DIR`) | Uses the final valid snapshot per `(message.id, requestId)`, skipping synthetic and API error entries. Adds `input`, `output`, `cache_creation`, and `cache_read` once. |

- Unchanged files are skipped on refresh via incremental metadata caching; truncated or malformed JSONL lines are counted in **Settings → Data health** without aborting scans.
- Token counts represent local log records, not billing invoices or subscription quotas.
- The server binds exclusively to `127.0.0.1` with strict `Host`, `Origin`, `Sec-Fetch-Site`, and custom header guards (`X-Tokenlark`).

## Development

```sh
npm run check           # TypeScript verification
npm test                # Automated unit & HTTP contract tests
npm run build           # Production Vite bundle + single-file CLI (dist/tokenlark.cjs)
node scripts/smoke.mjs  # End-to-end packaged CLI smoke test outside repo
```

For a Windows x64 single executable (`dist/Tokenlark-Windows-x64.exe`), build on Windows x64 with Node SEA support and `NODE_LICENSE` pointing to the Node `LICENSE` file, then run `npm run build:windows` and verify with `node scripts/smoke.mjs dist/Tokenlark-Windows-x64.exe`.

[MIT license](LICENSE)
