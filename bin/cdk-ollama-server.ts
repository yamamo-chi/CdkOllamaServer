#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib/core';
import { CdkNetworkStack } from '../lib/cdk-network-stack';
import { CdkOllamaStack } from '../lib/cdk-ollama-stack';

const app = new cdk.App();
const networkStack = new CdkNetworkStack(app, 'OllamaNetworkStack', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION
  }
});
new CdkOllamaStack(app, 'CdkOllamaServerStack', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION
  },
  eip: networkStack.eip,
  vpc: networkStack.vpc,
  ec2Sg: networkStack.ec2Sg
});
