#!/usr/bin/env node

import { App } from "aws-cdk-lib";
import { VectorStoreStack } from "../lib/vector-store-stack.js";

/** Parses a context value into a boolean with a fallback.
 * @param {unknown} value Context value to parse.
 * @param {boolean} fallback Default when value is undefined.
 * @returns {boolean} Parsed boolean value.
 */
function parseBoolean(value: unknown, fallback: boolean): boolean {
  if (value === undefined) {
    return fallback;
  }

  return String(value).toLowerCase() === "true";
}

/** Parses comma-separated principal ARNs from context.
 * @param {unknown} value Context value from CDK.
 * @returns {string[]} Parsed principal ARNs.
 */
function parsePrincipalArns(value: unknown): string[] {
  return String(value ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

const app = new App();

new VectorStoreStack(app, "VectorStoreStack", {
  collectionName:
    (app.node.tryGetContext("collectionName") as string | undefined) ??
    "decision-timeline-vectors",
  allowPublicAccess: parseBoolean(app.node.tryGetContext("allowPublicAccess"), true),
  allowedPrincipalArns: parsePrincipalArns(app.node.tryGetContext("allowedPrincipalArns")),
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION,
  },
});
