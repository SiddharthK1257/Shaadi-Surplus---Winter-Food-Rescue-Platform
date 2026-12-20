# Shaadi Surplus — Deployment Guide

> Region: **ap-southeast-2** · Account: via profile `shaadi-surplus` · Everything Free-Tier eligible

## Prerequisites

- Node.js 20+, AWS CLI v2 (`aws login --profile shaadi-surplus` for credentials)
- AWS CDK v2 (`npm install -g aws-cdk` or use repo-local `npx cdk`)
- Profile with region set: `aws configure set region ap-southeast-2 --profile shaadi-surplus`

## Step 1 — Deploy the backend stack (CDK)

```bash
cd infrastructure
npm install
npx cdk bootstrap aws://<ACCOUNT_ID>/ap-southeast-2 --profile shaadi-surplus
npx cdk deploy --all --profile shaadi-surplus
```

This creates:

| Resource | Name |
|---|---|
| DynamoDB × 6 | `shaadi-users`, `shaadi-listings`, `shaadi-claims`, `shaadi-notifications`, `shaadi-organizations`, `shaadi-campaigns` |
| Lambda (API) | `shaadi-surplus-api` (Express app, 512 MB / 30 s) |
| Lambda (expiry) | `shaadi-surplus-expiry` (hourly EventBridge schedule) |
| HTTP API | `shaadi-surplus-api` → routes `/api` and `/api/{proxy+}` |
| Cognito | User pool `shaadi-surplus-users` + web app client |
| SNS | Topic `shaadi-surplus-notifications` |
| IAM | 3 least-privilege roles (API, expiry, log retention) |

On success CDK prints the **Outputs** — copy these:

```
ApiBaseUrl        = https://<api-id>.execute-api.ap-southeast-2.amazonaws.com/api
UserPoolId        = ap-southeast-2_XXXXXXXXX
UserPoolClientId  = XXXXXXXXXXXXXXXXXXXXXXXXXX
SnsTopicArn       = arn:aws:sns:ap-southeast-2:<account>:shaadi-surplus-notifications
```

Redeploy after code changes: `npx cdk deploy --all` (only changed assets upload).
Teardown everything: `npx cdk destroy --all`.

## Step 2 — Subscribe to SNS email notifications

```bash
aws sns subscribe \
  --topic-arn <SnsTopicArn> \
  --protocol email \
  --notification-endpoint you@example.com \
  --profile shaadi-surplus
```

Confirm via the email AWS sends. Repeat per team member who should receive
claim/expiry/completion alerts. (There is no public subscribe endpoint —
subscriptions are operator-managed by design.)

## Step 3 — Deploy the frontend (AWS Amplify Hosting)

### Option A — Git-based CI/CD (recommended once repo is final)
1. AWS Console → **Amplify Hosting** → *Create new app* → connect GitHub repo
   `SiddharthK1257/Shaadi-Surplus---Winter-Food-Rescue-Platform` (branch `main`)
2. Amplify auto-detects `amplify.yml` at the repo root (app root = repository root)
3. Add **Environment variables** (from Step 1 outputs):
   - `VITE_API_BASE_URL` = `<ApiBaseUrl>`
   - `VITE_COGNITO_USER_POOL_ID` = `<UserPoolId>`
   - `VITE_COGNITO_CLIENT_ID` = `<UserPoolClientId>`
4. Save & deploy. Every push to `main` now auto-deploys.
5. Add the Amplify domain to backend CORS: update the `CORS_ORIGIN`
   environment variable on the `shaadi-surplus-api` Lambda (e.g.
   `https://main.d1234.amplifyapp.com`) and redeploy the stack.

### Option B — One-off direct deploy (fastest for the hackathon)
```bash
cd frontend
npm ci && npm run build
npx amplify init          # name: shaadi-surplus, env: prod, default editor
npx amplify add hosting   # Amplify Console hosting (or manual: S3+CloudFront)
npx amplify publish
```
Then set `VITE_API_BASE_URL` before `npm run build` (it's baked at build time).

## Step 4 — Verify the deployment

```bash
API=<ApiBaseUrl>   # from Step 1

curl $API/health                                   # → {"status":"ok",...}
curl $API/listings                                 # → seeded demo listings
curl -X POST $API/auth/login -H "Content-Type: application/json" \
  -d '{"email":"receiver@shaadishare.demo","password":"DemoPass@123"}'
```

Demo accounts (seeded automatically on first API call, skipped if data exists):

| Role | Email | Password |
|---|---|---|
| DONOR | donor@shaadishare.demo | DemoPass@123 |
| RECEIVER | receiver@shaadishare.demo | DemoPass@123 |
| VOLUNTEER | volunteer@shaadishare.demo | DemoPass@123 |
| SHELTER | shelter@shaadishare.demo | DemoPass@123 |
| ADMIN | admin@shaadishare.demo | AdminPass@123 |

> Change or disable these before any real users sign up
> (`SEED_DEMO_DATA=false` on the Lambda stops seeding).

## Step 5 — End-to-end workflow test

1. Register a **Donor** → create a listing (with all three safety checks)
2. Register a **Receiver** → Explore Food → see the listing with distance/ETA
3. Claim it → donor + receiver both get in-app notifications (+ SNS email if subscribed)
4. **Duplicate-claim check:** second receiver claims the same listing → `409 Conflict`
5. Donor confirms → receiver completes → listing `COMPLETED`, impact stats update
6. Wait for / manually invoke the expiry Lambda → expired listings flip to `EXPIRED`, pending claims cancel
7. Login as ADMIN → user list, listing moderation, analytics all scoped to ADMIN role

## Troubleshooting

| Symptom | Fix |
|---|---|
| CORS error in browser | Add the Amplify URL to Lambda env `CORS_ORIGIN`, redeploy |
| 401 on every call | Token expired (24 h) — log in again; check `VITE_COGNITO_*` vars |
| Lambda logs | CloudWatch → `/aws/lambda/shaadi-surplus-api` (7-day retention) |
| SNS email not arriving | Check spam; confirm subscription status in SNS console |
| Deploy fails on asset upload | `npx cdk deploy` again — S3 asset uploads are idempotent |

## Cost Control

- All services are Free-Tier eligible at hackathon scale (details in README)
- DynamoDB is **pay-per-request** — no idle charges; tables use `RETAIN` removal policy so `cdk destroy` never silently deletes data
- SNS: email channel only (SMS intentionally disabled)
- Track spend: AWS Settings → Billing; the account has Free-Plan credits
