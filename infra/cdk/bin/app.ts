#!/usr/bin/env node

import { App } from "aws-cdk-lib";
import { loadVectorStoreConfig } from "../lib/config/vector-store-config.js";
import { VectorStoreStack } from "../lib/stacks/vector-store-stack.js";

const app = new App();
const config = loadVectorStoreConfig({ context: app.node, env: process.env });

new VectorStoreStack(app, config.stackName, config);
