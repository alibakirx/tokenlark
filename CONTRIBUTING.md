# Contributing

Run npm ci, npm test and npm run build before opening a pull request. Run npm run dev for local UI work.

- For a new log format, provide a minimal synthetic example, the expected total and a regression test in test/report.test.ts. Include duplicate and incomplete events.
- Keep the browser independent of filesystem paths. Document changes to src/contract.ts. Update both languages in src/ui/i18n.ts.
- Check small screens and keyboard navigation. Use /?mode=demo for screenshots.
- Never attach session logs, private prompts, access tokens or local filenames. For bugs, include OS, Node version and minimal reproduction steps.
