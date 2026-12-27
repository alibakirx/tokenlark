![Tokenlark](docs/cover.png)

# Tokenlark

Local Codex and Claude Code token reports. Compare today and the last seven days by project, model and source. Explore charts, filter records and export CSV in a Turkish or English dashboard with four themes. No cloud account access, billing estimates or quota predictions.

![Dashboard with synthetic demo data](docs/demo.png)

## Run

Use Node 20.18+ (22+ recommended). Run from the repository root.

    git clone https://github.com/alibakirx/tokenlark.git
    cd tokenlark
    npm ci
    npm test
    npm run build
    npm start

Open http://127.0.0.1:4317/?mode=demo to explore synthetic data without scanning local logs. For real usage open http://127.0.0.1:4317/ or select Local. Stop with Ctrl+C. For UI development use npm run dev instead, refresh the page after edits and restart after server changes. On Windows use npm.cmd if PowerShell blocks npm.ps1.

## Contract

See src/contract.ts. GET /api/report accepts days=1 or 7 (default 7) and mode=local or demo (default local). Each row aggregates tokens for one local calendar day, source, project alias and model. generatedAt is the scan start. Project numbers may shift when the set of projects changes. Missing means no eligible files in the scan window. A partial source has unreadable files or skipped rows. skipped counts malformed rows, not unrelated events. Empty data does not imply zero usage outside the local files.

## Accounting

- Codex reads sessions under CODEX_HOME or ~/.codex. Unique response IDs take priority. For sessions without modern usage events in the scanned week, the fallback reads last_token_usage and deduplicates cumulative checkpoints. Cached input and reasoning are already included. Mixed-format sessions can omit older legacy-only events.
- Claude Code reads projects under CLAUDE_CONFIG_DIR or ~/.claude. Experimental. Assistant events use message and request IDs, with the last snapshot winning. Input, output, cache creation and cache reads are added once. Synthetic and error messages are excluded.
- The scanner checks .jsonl files modified since the beginning of the local seven-day window. Moved files with preserved old timestamps, incomplete logs and unrecognized formats can affect coverage. Tools can include automated jobs in their logs. Counts are not subscription usage percentages.

## Privacy and development

Use a trusted local machine. The loopback endpoint has no authentication. Never expose it via a tunnel or reverse proxy. Logs are streamed locally and only summary data is returned. Share demo mode only. Do not submit session files, raw logs, private paths or screenshots of real reports in issues. Use synthetic fixtures for tests. UI work stays in src/ui. Production serves the web build. Do not commit web, dist or node_modules.


## License

[MIT](LICENSE)
