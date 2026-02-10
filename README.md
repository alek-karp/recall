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

## Monorepo layout

- `apps/cli/`: Bun CLI application
- `infra/cdk/`: AWS CDK app for infrastructure (vector database stack)

## Vector database via CDK (OpenSearch Serverless)

Install infra dependencies:

```bash
bun run infra:install
```

Synthesize the infra stack:

```bash
bun run infra:synth
```

Deploy with optional context:

```bash
bun run infra:deploy -- \
  -c stackName=VectorStoreStack \
  -c collectionName=decision-timeline-vectors \
  -c allowPublicAccess=true \
  -c allowedPrincipalArns=arn:aws:iam::123456789012:role/my-app-role
```

Context flags:

- `collectionName`: OpenSearch Serverless collection name
- `stackName`: CDK stack name (default: `VectorStoreStack`)
- `allowPublicAccess`: `true|false` network policy mode
- `allowedPrincipalArns`: comma-separated IAM principals for data access
