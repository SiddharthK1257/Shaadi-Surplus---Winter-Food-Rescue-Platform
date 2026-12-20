# Shaadi Surplus — AWS Architecture

> Region: **ap-southeast-2** · Deployed via **AWS CDK** (`infrastructure/`) · Free Tier eligible

## System Overview

```
  Donor / Receiver / Admin browsers
                │ HTTPS
                ▼
┌───────────────────────────────────────────────┐
│           AWS Amplify Hosting                 │
│     React 18 + Vite SPA (frontend/)           │
└───────────────────┬───────────────────────────┘
                    │ Authorization: Bearer <Cognito JWT>
                    ▼
┌───────────────────────────────────────────────┐
│       Amazon API Gateway (HTTP API)           │
│   CORS · routes /api/{proxy+} → Lambda        │
└───────────────────┬───────────────────────────┘
                    ▼
┌───────────────────────────────────────────────┐
│      AWS Lambda — shaadi-surplus-api          │
│  Existing Express app, unchanged:             │
│  handlers/{auth,listings,claims,admin,        │
│  notifications,shelter} · matching-engine ·   │
│  claimExecutor · security middleware          │
└───┬───────────────┬───────────────┬───────────┘
    ▼               ▼               ▼
┌─────────┐  ┌────────────┐  ┌──────────────┐
│DynamoDB │  │ Amazon SNS │  │   Cognito    │
│6 tables │  │ email topic│  │  User Pool   │
└─────────┘  └────────────┘  └──────────────┘
                    ▲
┌───────────────────────────────────────────────┐
│  EventBridge Scheduler (hourly)               │
│    → shaadi-surplus-expiry Lambda             │
│  Expires listings past safePickupDeadline,    │
│  cancels pending claims, notifies users       │
└───────────────────────────────────────────────┘
```

## Components

### 1. Frontend — AWS Amplify Hosting
- React 18 + Vite SPA, deployed from `frontend/` (build spec: `amplify.yml`)
- Environment variable `VITE_API_BASE_URL` points at the API Gateway endpoint
- Unchanged UI: all pages, components, routes and styling preserved

### 2. Authentication — Amazon Cognito
- User pool `shaadi-surplus-users`; email sign-in, self sign-up enabled
- Password policy: 8+ chars, upper/lower/digit/symbol
- Custom attributes: `custom:role` (DONOR / RECEIVER / NGO / SHELTER / VOLUNTEER / ADMIN), `custom:fullName`, `custom:organizationName`, `custom:maxPickupCapacity`, `custom:foodPreference`
- Passwords are hashed and managed by Cognito — the application never sees or stores them
- JWTs issued by Cognito are verified by the backend (`middleware/auth.js`)

### 3. API — API Gateway (HTTP) → Lambda
- Single Lambda wraps the **existing Express app** (`backend/src/index.js`) via `serverless-http` — every route, middleware and feature behaves identically to local dev
- CORS handled by API Gateway preflight + Express middleware
- All business logic routes preserved:
  `/api/auth/*` · `/api/listings/*` (incl. `/stats`, `/ai-extract`, `/matches`) · `/api/claims/*` (incl. `/my-claims`, confirm/complete/cancel) · `/api/admin/*` · `/api/notifications` · `/api/shelter/*`

### 4. Database — Amazon DynamoDB (pay-per-request)

| Table | Partition key | GSIs |
|---|---|---|
| `shaadi-users` | `userId` | `email-index` |
| `shaadi-listings` | `listingId` | `status-createdAt-index` (discovery feed), `donorId-index` (donor dashboard) |
| `shaadi-claims` | `claimId` | `listingId-index`, `receiverId-index` |
| `shaadi-notifications` | `notificationId` | `userId-createdAt-index`; 90-day TTL |
| `shaadi-organizations` | `orgId` | shelter settings + org profiles |
| `shaadi-campaigns` | `campaignId` | Winter Food Rescue 2026 tracking |

**Concurrency-critical design — duplicate-claim prevention:**
Claiming a listing runs as a **DynamoDB transaction** (`store/dynamodbStore.js → claimListingConditional`):
1. `Update` listing item with `ConditionExpression: status IN (OPEN, AVAILABLE)` → sets `CLAIMED`, `claimedBy`, `claimedAt`
2. `Put` the new claim item

Both succeed or neither does. Two receivers racing for the same listing: exactly one wins; the loser receives a clean `409 Conflict`. This is atomic across all concurrent Lambda execution environments (the in-memory cache is a read-through optimization only, never the source of truth for claims).

**Storage adapter:** all code depends on the store interface exported by `src/store/`. Locally it's backed by `memoryStore.js` (in-memory, seeded demo data); in Lambda, `lambda/api-handler.js` swaps in `dynamodbStore.js` before the app loads — handlers are byte-identical in both environments.

### 5. Notifications — Amazon SNS
- Topic `shaadi-surplus-notifications` (email protocol)
- Published events: `NEW_LISTING`, `CLAIM_CREATED`, `PICKUP_CONFIRMED`, `DONATION_COMPLETED`, `CLAIM_CANCELLED`, `LISTING_EXPIRED`
- In-app notifications always written to `shaadi-notifications` (this is what the Notifications page reads); SNS is the parallel email channel
- SMS is intentionally **not** used (paid); email is Free-Tier eligible
- Topic subscriptions are managed manually per authorized user — no public subscribe endpoint exists

### 6. Scheduled expiry — EventBridge + Lambda
- Rule `shaadi-surplus-expiry-check` fires hourly
- Queries the `status-createdAt-index` GSI for live listings (no table scan)
- Conditional status transitions (`OPEN/AVAILABLE/CLAIMED → EXPIRED`) using server-side time only
- Cancels affected `PENDING` claims (conditional writes) and notifies donors/receivers

## Security Model

| Concern | Control |
|---|---|
| Credentials | None in code. Lambda uses IAM execution roles; frontend talks only Cognito + API Gateway over HTTPS |
| Least privilege | API Lambda role: tables (read/write), SNS topic (publish only), Cognito (AdminGet/Update/List only). Expiry Lambda: 3 tables + SNS publish |
| Input validation | AJV validators + `securityMiddleware.inputSanitizer` on every write |
| AuthZ | `authenticateToken` + `authorizeRoles` per route; object-level checks (donor owns listing, receiver owns claim) |
| Rate limiting | Global limiter + stricter admin limiter + auth limiter (30/15 min) |
| Headers | helmet + custom security headers |
| Duplicate claims | DynamoDB transaction with conditional write (above) |
| Expiry integrity | Server-side clock only; grace period env-configurable |
| Data retention | Notifications auto-expire (DynamoDB TTL, 90 days) |

## Deployment Flow

`infrastructure/` (CDK, TypeScript API in JS) → `npx cdk deploy --all`
creates everything above and prints `ApiBaseUrl`, `UserPoolId`, `UserPoolClientId`, `SnsTopicArn` outputs. Amplify Hosting consumes those values as environment variables. See `docs/DEPLOYMENT.md` for the step-by-step.
