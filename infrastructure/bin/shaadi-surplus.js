#!/usr/bin/env node
const { App } = require('aws-cdk-lib');
const { ShaadiSurplusStack } = require('../lib/shaadi-surplus-stack');

const app = new App();

new ShaadiSurplusStack(app, 'ShaadiSurplusStack', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION || 'ap-southeast-2',
  },
  tags: {
    Project: 'ShaadiSurplus',
    Event: 'WeMakeDevsWinterHacks2026',
  },
});
