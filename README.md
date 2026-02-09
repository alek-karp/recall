# recall

Install dependencies:

```bash
bun install
```

Run the CLI:

```bash
bun run decision-timeline <repoUrl> <filePath>
```

Required environment variables:

- `GITHUB_TOKEN`
- `OPENAI_API_KEY`

Options:

- `--format md|text|json` (default: `md`)
- `--out <file>` (also writes `history.json` and `timeline.json` beside the output file)
- `--max-events <n>` (default: `15`)
- `--demo` (compact output, minimal logs, demo defaults)
