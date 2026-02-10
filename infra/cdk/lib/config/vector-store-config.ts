import type { Environment } from "aws-cdk-lib";

export interface VectorStoreConfig {
  stackName: string;
  collectionName: string;
  allowPublicAccess: boolean;
  allowedPrincipalArns: string[];
  env: Environment;
}

const DEFAULT_STACK_NAME = "VectorStoreStack";
const DEFAULT_COLLECTION_NAME = "decision-timeline-vectors";

/** Parses a context value into a boolean with a fallback. */
function parseBoolean(value: unknown, fallback: boolean): boolean {
  if (value === undefined) {
    return fallback;
  }

  return String(value).toLowerCase() === "true";
}

/** Parses comma-separated principal ARNs from context. */
function parsePrincipalArns(value: unknown): string[] {
  return String(value ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

/** Reads and normalizes vector store CDK context and environment settings. */
export function loadVectorStoreConfig(args: {
  context: { tryGetContext(name: string): unknown };
  env: NodeJS.ProcessEnv;
}): VectorStoreConfig {
  const { context, env } = args;

  return {
    stackName: (context.tryGetContext("stackName") as string | undefined) ?? DEFAULT_STACK_NAME,
    collectionName:
      (context.tryGetContext("collectionName") as string | undefined) ?? DEFAULT_COLLECTION_NAME,
    allowPublicAccess: parseBoolean(context.tryGetContext("allowPublicAccess"), true),
    allowedPrincipalArns: parsePrincipalArns(context.tryGetContext("allowedPrincipalArns")),
    env: {
      account: env.CDK_DEFAULT_ACCOUNT,
      region: env.CDK_DEFAULT_REGION,
    },
  };
}
