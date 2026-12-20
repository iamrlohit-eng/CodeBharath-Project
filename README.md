# ConsentOS Privacy Governance Workspace

ConsentOS is a privacy-governance demonstration built around an integrated shopping
experience. It shows how consent decisions, audit trails, access monitoring, retention,
and personal-data erasure can be enforced across persistent application data.

The workspace contains three related parts:

- **`consent-os/`** — the primary Next.js implementation
- **`frontend/`** — an independent React/Vite/Express implementation
- **`seed_app/`** — the original Python seed application and synthetic data

> **Guidance only:** ConsentOS is a technology demonstration, not a legal-compliance
> certification or legal advice. Generated certificates, incident alerts, and regulator
> drafts are explicitly labeled as guidance. Existing backups, copies held by third
> parties, screenshots, and already-sent messages cannot be recalled by the application.

## Features

- User-level consent grant and withdrawal
- SHA-256 hash-chained consent ledger
- Consent enforcement for storefront operations
- Two-layer SQLite storage:
  - relational customer, order, consent, and audit records
  - behavioral profile documents
- Two-layer personal-data erasure
- Retention-expiry simulation
- Access logging and deterministic breach detection
- English, Kannada, and Hindi incident templates
- User-facing erasure certificates and incident report drafts
- Live governance dashboard and shopping demo
- Resettable, synthetic demo data

## Workspace Layout

```text
ai-studio/code/
├── package.json          # Workspace commands for both applications
├── README.md
├── consent-os/           # Next.js App Router application
├── frontend/             # React 19 + Vite + Express application
└── seed_app/             # Original Python seed app
```

## Primary Application: ConsentOS

Run the Next.js application from the workspace root:

```powershell
npm run install:app
npm run dev
```

Open:

- `http://localhost:3000/` — redirects to the unified login page
- `http://localhost:3000/login` — customer or developer login
- `http://localhost:3000/shop` — VastraShop demo storefront
- `http://localhost:3000/dashboard` — governance dashboard

### Demo Login

- **Customer:** enter a seeded name as both username and password; the first name
  alone or the full seeded name both work. For example, `Sunita` / `Sunita` signs in
  to the `Sunita Rao` demo account. Matching is case-insensitive. Customers can view
  and change only their own consent choices,
  request erasure, and use their own storefront.
- **Developer:** username `lohith`, password `lohith`. This opens the governance
  dashboard and developer-only controls.

The application stores an eight-hour signed, HttpOnly session cookie and a
role-specific convenience record in browser local storage. For production, configure
`CONSENTOS_SESSION_SECRET` with a strong secret; the built-in fallback is for local
demonstration only.

Customer consent withdrawals and erasure requests are written to the Layer 1
`privacy_requests` table. The dashboard refreshes its masked request list every five
seconds and can inspect or process requests.

The storefront, consent dashboard, erasure certificate, and incident PDF include
plain-English DPDP Act demonstration notices. They are guidance only and do not claim
legal compliance.

You can also run commands from `consent-os/` directly:

```powershell
cd consent-os
npm install
npm run dev
```

### Root Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start `consent-os` in development mode |
| `npm run build` | Build the Next.js application |
| `npm run start` | Start the built Next.js application |
| `npm run typecheck` | Run the Next.js TypeScript check |
| `npm run test:demo` | Run the ConsentOS smoke test against a running server |
| `npm run dev:frontend` | Start the independent Vite/Express application |
| `npm run build:frontend` | Build the frontend application |
| `npm run start:frontend` | Start the frontend server |
| `npm run typecheck:frontend` | Type-check the frontend project |
| `npm run install:app` | Install Next.js dependencies |
| `npm run install:frontend` | Install frontend dependencies |

### Build and Verification

```powershell
npm run typecheck
npm run build
npm run test:demo
```

For the smoke test, start the Next.js server first. The default target is
`http://localhost:3000`; set `BASE_URL` when using another address:

```powershell
$env:BASE_URL = "http://localhost:3000"
npm run test:demo
```

## ConsentOS Architecture

The primary app is a Next.js 15 application using React 19, TypeScript, and
`better-sqlite3`.

### Data Storage

The databases are persisted under `consent-os/data/`:

| Database | Content |
|---|---|
| `layer1_sql.db` | Users, orders, consent ledger, blocked attempts, access logs, erasure certificates, and incidents |
| `layer2_profile_store.db` | Location history, preferences, device information, and marketing tags |

SQLite connections use WAL mode and cache a singleton connection for the application.
The demo database is seeded automatically when no users exist.

### Core Modules

| Module | Responsibility |
|---|---|
| `src/lib/db/` | SQLite connections and demo data seeding |
| `src/lib/crypto/hashChain.ts` | Hash-chained consent audit entries and chain verification |
| `src/lib/crypto/privacyUtils.ts` | User keys and PII masking |
| `src/lib/middleware/consentGate.ts` | Consent and erasure enforcement |
| `src/lib/middleware/accessLogger.ts` | Access audit logging |
| `src/lib/middleware/breachEngine.ts` | Deterministic incident detection |
| `src/lib/middleware/erasureEngine.ts` | Coordinated two-layer erasure |
| `src/lib/templates/alerts.ts` | English, Kannada, and Hindi incident text |
| `src/lib/export/pdfGenerator.ts` | Client-side PDF generation |

## Demo Data

The primary demo subject is:

- User ID: `user_402`
- Name: Sunita Rao
- 2 stored orders
- Initial granted consents for order updates, marketing, delivery, and recommendations
- A two-layer profile record

The database also includes synthetic users `user_301` through `user_420`, with the
`user_402` entry retained as the primary storefront subject.

All data is synthetic and is safe to reset.

## Storefront Actions

The VastraShop page exercises consent enforcement through live API calls:

- Send an order-update email
- Send a promotional email
- Dispatch a delivery call or SMS
- Load location-based recommendations
- Simulate a bulk export

A withdrawn purpose or erased user is rejected with `403`. Allowed actions return a
live result and an access or enforcement record.

## Governance API

### Protected App Routes

| Method | Route | Purpose |
|---|---|---|
| `POST` | `/api/app/send-promo` | Marketing email |
| `POST` | `/api/app/order-update` | Order-update email |
| `POST` | `/api/app/delivery-call` | Delivery notification |
| `POST` | `/api/app/recommendations` | Location recommendations |
| `POST` | `/api/app/export-users` | Bulk-export and breach simulation |

### Governance Routes

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/api/governance/state` | User state and dashboard records |
| `POST` | `/api/governance/consent` | Grant or withdraw consent |
| `GET` | `/api/governance/verify-chain` | Verify the consent hash chain |
| `POST` | `/api/governance/erasure` | Perform on-demand erasure |
| `POST` | `/api/governance/retention` | Simulate retention expiry |
| `GET` | `/api/governance/incidents` | List incidents and access logs |
| `POST` | `/api/governance/reset` | Restore the seeded databases |

## Incident Detection

The breach engine evaluates access events using deterministic rules:

1. More than 50 distinct affected users triggers the volume rule.
2. More than 50 records accessed within 60 seconds triggers the volume rule.
3. An actor other than `SYSTEM_ADMIN` accessing PII triggers the role rule.

Detected incidents store affected users and fields, containment information,
multilingual user alerts, and a guidance-only regulator draft.

## Erasure Behavior

On-demand or retention-driven erasure:

1. Replaces relational PII fields with `[ERASED]`.
2. Marks the user as erased.
3. Anonymizes order ownership while retaining order and financial records.
4. Appends withdrawal entries to the consent ledger.
5. Removes the user's profile document from the second database.
6. Creates an erasure certificate with a SHA-256 proof and limitation notice.

Erasure is demonstrated locally and does not propagate to external systems.

## Independent Vite/Express Frontend

The `frontend/` project is a separate React 19 application with Vite and Express.
It has its own SQLite databases under `frontend/data/` and does not call the Next.js
API routes.

Start it from the workspace root:

```powershell
npm run install:frontend
npm run dev:frontend
```

The frontend defaults to port `3000`. To run both applications at the same time, choose
a different frontend port:

```powershell
$env:PORT = "3001"
npm run dev:frontend
```

For more details, see [frontend/README.md](frontend/README.md).

## Python Seed App

`seed_app/` contains the original standalone Python storefront:

```powershell
cd seed_app
python app.py
```

It is available at `http://localhost:8000` by default and requires Python 3 with no
third-party packages.

The seed database can be rebuilt with:

```powershell
cd seed_app
python seed.py
```
