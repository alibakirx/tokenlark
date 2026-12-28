![Tokenlark](docs/cover.png)

# Tokenlark

See where your coding agents spend tokens and how much Antigravity quota you have left. Tokenlark runs on your computer, with an English or Turkish interface.

[Download v0.2.0](https://github.com/alibakirx/tokenlark/releases/tag/v0.2.0) · [Setup](#quick-start) · [How counts work](#how-counts-work) · [Contributing](CONTRIBUTING.md)

![Overview with seven days of sample token counts and four sample quota gauges](docs/demo.png)

## Quick start

Install Node.js 20.18 or newer (22 recommended). Clone the repository or unpack the release ZIP and open the folder containing `package.json`. Skip the first two commands if you downloaded the ZIP.

```sh
git clone https://github.com/alibakirx/tokenlark.git
cd tokenlark
npm ci
npm run build
npm start
```

Open [Tokenlark](http://127.0.0.1:4317/) in your browser. Keep the terminal open while using the dashboard. Press Ctrl+C to stop it. On Windows, use `npm.cmd` if PowerShell blocks `npm.ps1`.

1. **Explore the sample report.** The first visit opens with synthetic data. Choose Today or Last 7 Days and switch between Daily and Cumulative charts.
2. **Switch to your own data.** Select **Clear demo data** or open [local mode](http://127.0.0.1:4317/?mode=local). This leaves your log files untouched. The browser remembers when you dismiss the demo. Reopen [demo mode](http://127.0.0.1:4317/?mode=demo) for screenshots.
3. **Choose active tools.** Toggle Codex, Claude and Antigravity to change what you see. These controls filter the display. Local mode still scans both token sources.
4. **Explore a project or export records.** Search Records by project, model, source or date. Select **Export CSV** to save the filtered token rows.

## Antigravity quota

![Demo of five-hour and weekly remaining percentages for two Antigravity model groups](docs/quota.png)

With the Antigravity CLI installed and signed in, select **Check quota** on Overview. This runs `agy usage --json` and may contact Google. Select **Refresh quota** for an updated reading. Demo mode never invokes the CLI.

- Gemini Models and Claude and GPT models have separate five-hour and weekly windows. Reset times appear when provided.
- These percentages stay separate from token totals and CSV exports.
- Windows uses `%USERPROFILE%\AppData\Local\agy\bin\agy.exe`. Other systems need `agy` on PATH. If the check fails, verify the command in your terminal. The parser expects the supported English group and window labels.

## How counts work

| Source | Default location | Accounting |
| --- | --- | --- |
| Codex | `~/.codex/sessions` | Counts unique response IDs. Cached input and reasoning are already included. |
| Claude Code (experimental) | `~/.claude/projects` | Uses the last snapshot per message and request ID. Adds input, output, cache creation and cache reads once. Skips synthetic and error messages. |

Override the parent directories with `CODEX_HOME` or `CLAUDE_CONFIG_DIR`. The scanner checks JSONL files modified since the start of the last seven local calendar days. It can include automated jobs. Missing files, partial logs and unrecognized formats can affect coverage. Claude Code accounting has been tested with synthetic fixtures only.

For Codex sessions without modern usage records in the scanned week, Tokenlark uses `last_token_usage` and deduplicates cumulative checkpoints. Mixed-format sessions can omit older legacy-only events. Token counts do not establish cost or subscription limits.

![Filtered records and CSV export controls showing synthetic data](docs/records.png)

## Privacy and troubleshooting

- Token reports are computed locally. The browser receives summaries with project aliases. Alias numbers may shift when the set of projects changes. Preferences are stored in your browser.
- **Missing** means no eligible log files were found. **Partial** means some files or rows could not be read. The skipped count covers malformed rows. Check the source directory and date range before interpreting an empty chart.
- The server binds to `127.0.0.1:4317` without authentication. Use a trusted machine and keep the port private. Share only demo screenshots. Never attach session logs or personal reports to issues.

## Development

Run `npm test` for the automated tests and `npm run check` for TypeScript. Use `npm run dev` instead of `npm start` during development. Refresh after UI edits and restart after server changes.

- `GET /api/report?days=7&mode=demo` accepts 1 or 7 days and local or demo mode. API defaults are seven days and local mode. See [report types](src/contract.ts).
- `POST /api/antigravity` requires a same-origin request and the `X-Tokenlark: quota` header. It returns the recognized quota windows.

[MIT license](LICENSE)
