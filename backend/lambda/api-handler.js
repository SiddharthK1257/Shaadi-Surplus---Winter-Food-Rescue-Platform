/**
 * AWS Lambda handler for the Shaadi Surplus API.
 *
 * Wraps the EXISTING Express application (src/index.js) using serverless-http,
 * so every route, middleware, and service behaves exactly as it does locally.
 * The only change: the storage layer is swapped from the in-memory store to
 * DynamoDB via an environment switch (STORE=dynamodb), applied by patching the
 * require cache before the app loads.
 */

// Route the store import to DynamoDB before the app (and its handlers) load.
// All backend code requires '../store/memoryStore'; we keep that specifier but
// serve the DynamoDB-backed implementation when running in Lambda.
process.env.SHAADI_STORE = process.env.SHAADI_STORE || 'dynamodb';

if (process.env.SHAADI_STORE === 'dynamodb') {
  const path = require('path');
  // In Lambda the code root is the backend/ directory, so __dirname is
  // <root>/lambda and src lives one level up. Locally this file sits in
  // backend/lambda too, so the same relative path works in both.
  const memoryStorePath = require.resolve(path.join(__dirname, '../src/store/memoryStore.js'));
  const dynamoStorePath = require.resolve(path.join(__dirname, '../src/store/dynamodbStore.js'));
  require.cache[memoryStorePath] = {
    id: memoryStorePath,
    filename: memoryStorePath,
    loaded: true,
    exports: require(dynamoStorePath),
  };
}

const serverless = require('serverless-http');
const path = require('path');
const app = require(path.join(__dirname, '../src/index.js'));

// Seed demo data (idempotent) on cold start so the platform is never empty.
const store = require(path.join(__dirname, '../src/store/dynamodbStore.js'));

let initialized = false;
const warmup = (async () => {
  try {
    if (process.env.SEED_DEMO_DATA === 'true') {
      const result = await store.seedDemoDataIfEmpty();
      if (result.seeded) console.log('Demo data seeded:', result);
    }
    initialized = true;
  } catch (err) {
    console.error('Cold-start init failed (will retry on next invocation):', err);
  }
})();

const wrapped = serverless(app);

exports.handler = async (event, context) => {
  // Give the warm-up a short window to finish without blocking requests
  await Promise.race([
    warmup,
    new Promise((resolve) => setTimeout(resolve, 2500)),
  ]);
  context.callbackWaitsForEmptyEventLoop = false;
  return wrapped(event, context);
};
