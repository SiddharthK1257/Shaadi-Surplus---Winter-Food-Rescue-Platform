<div align="center">

# 🍛 Shaadi Surplus

### Winter Food Rescue Platform

**Turning winter wedding surplus into community meals.**

Connect weddings, hotels & event organizers with NGOs, shelters & community kitchens — so no feast goes to waste this winter.

[![AWS](https://img.shields.io/badge/AWS-Serverless-FF9900?logo=amazonwebservices&logoColor=white)](https://aws.amazon.com)
[![React](https://img.shields.io/badge/React_18-Vite-61DAFB?logo=react&logoColor=white)](https://react.dev)
[![Lambda](https://img.shields.io/badge/AWS_Lambda-Node.js_20-FF9900?logo=awslambda&logoColor=white)](https://aws.amazon.com/lambda/)
[![DynamoDB](https://img.shields.io/badge/Amazon_DynamoDB-Single_Digit_ms-4053D6?logo=amazonwebservices&logoColor=white)](https://aws.amazon.com/dynamodb/)
[![Cognito](https://img.shields.io/badge/Amazon_Cognito-Secure_Auth-DD344C?logo=amazonwebservices&logoColor=white)](https://aws.amazon.com/cognito/)
[![License](https://img.shields.io/badge/Hackathon-WeMakeDevs_Winter_2026-8A2BE2)](#)

</div>

---

## 💡 The Problem

Every winter, thousands of weddings, Christmas celebrations, New Year parties and community feasts across India generate **tons of untouched, perfectly good food** — while shelters and community kitchens turn people away hungry. The gap isn't generosity; it's **logistics and discovery**.

## ✨ The Solution

**Shaadi Surplus** is a real-time food rescue marketplace that:

- 📋 Lets **donors** post surplus food listings in under a minute
- 🔍 Lets **receivers** discover nearby food with distance, dietary & serving filters
- 🧠 **Intelligently matches** listings to the best-suited receivers with a 0–100 score
- 🤝 Handles the full claim lifecycle: claim → confirm → pickup → complete
- 🔔 Notifies both sides at every step
- 📊 Tracks rescue impact — servings saved, meals delivered, waste diverted

## 🧠 Intelligent Matching Engine

The heart of the platform — every listing is scored against every eligible receiver:

| Factor | Weight | How it works |
|---|---|---|
| 📏 Distance suitability | 35% | Haversine great-circle distance vs. collection radius |
| ⏰ Deadline feasibility | 35% | Hours remaining vs. safe pickup deadline |
| 📦 Capacity suitability | 20% | Receiver's max pickup capacity vs. listing servings |
| 🥗 Food compatibility | 10% | Veg / Non-veg / Mixed preference alignment |

Each match shows: **score out of 100 · distance in km · ETA (minutes) · receiver capacity · feasibility status** — with a transparent per-factor breakdown. Receivers are ranked most-suitable-first.

> ⚠️ The score is a ranking aid only — never a food-safety guarantee. Donor-side safety attestation (temperature, packaging, visual inspection) is captured on every listing.

## 🏗️ Architecture

<div align="center">

```
                    ┌─────────────────────────────────────────────┐
                    │            AWS Amplify Hosting              │
                    │        React 18 + Vite + Tailwind SPA       │
                    └──────────────────┬──────────────────────────┘
                                       │ HTTPS (JWT)
                    ┌──────────────────▼──────────────────────────┐
                    │         Amazon Cognito User Pool            │
                    │   Register / Login / custom:role claims     │
                    └──────────────────┬──────────────────────────┘
                                       │
        ┌──────────────────────────────▼──────────────────────────────┐
        │                Amazon API Gateway (HTTP API)                │
        │                     /api/*  ·  CORS  ·  JWT authorizer      │
        └──────────────────────────────┬──────────────────────────────┘
                                       │
                    ┌──────────────────▼──────────────────────────┐
                    │         AWS Lambda (Node.js 20)             │
                    │   Express app — 6 route modules, matching   │
                    │   engine, claim executor, safety checks     │
                    └───┬──────────────┬───────────────┬──────────┘
                        │              │               │
          ┌─────────────▼──┐  ┌────────▼────────┐  ┌──▼──────────────┐
          │   DynamoDB     │  │   Amazon SNS    │  │  EventBridge    │
          │  6 tables —    │  │  email alerts   │  │  Scheduler →    │
          │  conditional   │  │  claim / expiry │  │  expiry Lambda  │
          │  claim writes  │  │  / completion   │  │  (hourly)       │
          └────────────────┘  └─────────────────┘  └─────────────────┘
```

</div>

### Data Model (DynamoDB)

| Table | PK | GSI / notes |
|---|---|---|
| `shaadi-users` | `userId` | Email lookup index; role as `custom:role` in Cognito |
| `shaadi-listings` | `listingId` | Status+createdAt GSI for discovery feed; atomic status transition on claim |
| `shaadi-claims` | `claimId` | Listing-index + receiver-index; **one active claim per listing** enforced via conditional writes |
| `shaadi-notifications` | `notificationId` | User-index, newest-first |
| `shaadi-organizations` | `orgId` | Receiver capacity & preference profiles |
| `shaadi-campaigns` | `campaignId` | Winter Food Rescue 2026 campaign tracking |

**Duplicate-claim safety:** claims execute inside a DynamoDB **transaction** — the listing item is read with a condition on `status = OPEN` and written to `CLAIMED` in one atomic operation. Two receivers racing for the same tray: exactly one wins, the other gets a clean 409.

## 🚀 Features

**Donors (wedding organizers, hotels, caterers)**
- Post listings: food name, type (veg/non-veg), servings, quantity, storage conditions, pickup location w/ coordinates, safe pickup deadline, winter campaign tag
- AI-powered listing extraction (Amazon Bedrock) — paste a catering menu, get structured fields
- Incoming claim alerts with confirm/decline
- Donation history & impact stats

**Receivers (NGOs, shelters, community kitchens)**
- Discover feed with distance, dietary and serving filters
- One-tap claim with real-time availability protection
- My Claims dashboard: pending / confirmed / completed
- Matching recommendations with score breakdowns

**Administrators**
- User management & verification
- Listing moderation
- Platform-wide analytics

**Everyone**
- Role-based access control (DONOR / RECEIVER / NGO / SHELTER / VOLUNTEER / ADMIN)
- In-app + SNS email notifications
- Impact dashboard: servings rescued, listings completed, active campaigns

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, Tailwind CSS, Framer Motion, Recharts, React Router 7 |
| Backend | Node.js 20, Express 4 (serverless-wrapped), AJV validation |
| Auth | Amazon Cognito (JWT, custom role claims) |
| API | Amazon API Gateway HTTP API → AWS Lambda |
| Database | Amazon DynamoDB (pay-per-request) |
| Notifications | Amazon SNS (email) + in-app |
| Scheduling | Amazon EventBridge Scheduler |
| AI | Amazon Bedrock (listing extraction) |
| IaC | AWS CDK (TypeScript) |
| Hosting | AWS Amplify Hosting |

## 📁 Project Structure

```
Shaadi Surplus/
├── frontend/                  # React 18 + Vite SPA
│   ├── src/
│   │   ├── pages/             # Donor, Receiver, Admin, Volunteer dashboards
│   │   ├── components/        # Navbar, Hero, badges, form inputs
│   │   ├── context/           # AuthContext, DemoModeContext
│   │   ├── services/          # apiService (central API client)
│   │   └── config/            # apiConfig (env-driven endpoints)
│   └── vite.config.js
├── backend/                   # Express API (deployed to Lambda)
│   ├── src/
│   │   ├── handlers/          # auth, listings, claims, admin, notifications, shelter
│   │   ├── services/          # matching-engine, claimExecutor, SNS, expiry, Bedrock AI
│   │   ├── middleware/        # auth, validation, security (helmet, rate-limit, sanitize)
│   │   ├── repositories/      # DynamoDB data layer
│   │   └── config/            # AWS region config
│   └── tests/
├── infrastructure/            # AWS CDK app (TypeScript)
│   └── lib/                   # Stacks: DynamoDB, Lambda+APIGW, Cognito, SNS, Amplify
└── docs/                      # Architecture & deployment documentation
```

## 🏁 Getting Started (Local)

**Prerequisites:** Node.js 20+, AWS CLI v2 (configured), AWS CDK v2

```bash
# Backend
cd backend
npm install
cp .env.example .env          # fill in values
npm run dev                   # http://localhost:3001/api

# Frontend (new terminal)
cd frontend
npm install
cp .env.example .env          # set VITE_API_BASE_URL=http://localhost:3001/api
npm run dev                   # http://localhost:5173
```

## ☁️ Deployment

**🟢 LIVE:** [https://main.d3avsi661qcjwr.amplifyapp.com](https://main.d3avsi661qcjwr.amplifyapp.com)

Full deployment guide: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) · Architecture deep-dive: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)

| Component | Live endpoint |
|---|---|
| Frontend (Amplify) | https://main.d3avsi661qcjwr.amplifyapp.com |
| API (API GW → Lambda) | https://7ya18r2rif.execute-api.ap-southeast-2.amazonaws.com/api |
| Health check | https://7ya18r2rif.execute-api.ap-southeast-2.amazonaws.com/api/health |

```bash
cd infrastructure
npm install
npx cdk bootstrap aws://<ACCOUNT_ID>/ap-southeast-2
npx cdk deploy --all        # DynamoDB + Lambda + API GW + Cognito + SNS + Scheduler
```

All resources run in **ap-southeast-2**, use IAM least-privilege roles, and stay within the AWS Free Tier. No hardcoded credentials anywhere — the frontend talks only to Cognito + API Gateway over HTTPS.

## 🔐 Security

- 🔑 Passwords hashed & managed by **Cognito** — never stored or logged by the app
- 🛡️ Every API route verifies Cognito JWTs; roles checked server-side per route
- 🧼 Input validation (AJV schemas) + sanitization middleware on all writes
- 🚦 Rate limiting on auth and admin routes; helmet security headers
- 🔒 Conditional DynamoDB writes prevent duplicate claims & lost updates
- 🚫 No AWS credentials in frontend code — IAM execution roles only
- 📵 CORS restricted to the Amplify app origin

## 🧪 Testing the Full Workflow

1. Register a donor → create a listing
2. Register a receiver → discover the listing nearby → view matching scores
3. Claim it → donor + receiver both notified (in-app + email)
4. Donor confirms → receiver completes pickup
5. Impact statistics update; listing marked COMPLETED
6. Try a duplicate claim (should 409), an expired claim, and an unauthorized request (should 401/403)

## 🗺️ Roadmap

- [x] Matching engine v1 (distance / deadline / capacity / preference)
- [x] AWS serverless backend
- [ ] Volunteer delivery routing
- [ ] Real-time map view of active listings
- [ ] Multi-language UI (Hindi, Punjabi)
- [ ] WhatsApp notification channel

## 👥 Team

Built for **WeMakeDevs Winter Hacks 2026** ❄️

<div align="center">

**🧡 Every plate counts. Rescue the surplus.**

</div>
