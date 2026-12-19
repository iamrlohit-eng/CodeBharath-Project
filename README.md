# ConsentOS

**Drop-in Privacy Governance Engine — Give. Withdraw. Erase. Prove it.**

ConsentOS is a full-stack privacy governance dashboard paired with an integrated seed e-commerce app (**SilkThread Store**, `/shop`). Every consent change, blocked request, two-layer erasure, retention notice, erasure certificate, audit chain check, and breach incident is persisted to real on-disk SQLite databases (`node:sqlite`) via Express API routes.

> **GUIDANCE ONLY** — This system does not certify legal compliance. Copies held by third parties, prior backups, screenshots, and already-sent messages cannot be recalled by this tool.

---

## Features

### 1. Governance Dashboard (`/dashboard` & `/`)
- **Persistent Compliance Banner:** Always-visible amber guidance-only notice explaining the limits of software erasure and automated reporting.
- **Global Controls:**
  - **Language Switcher (`English` | `ಕನ್ನಡ`):** Toggles bilingual labels across consent purposes, KPI states, alerts, and notices.
  - **PII Privacy Mask Toggle (`Masked` | `Revealed`):** Defaults to masked display (`su**@gmail.com`, `98**10`). Erased subjects always show `[ERASED]` in both modes.
  - **Instant Subject Lookup:** Search by `user_id` (default `user_402` — Sunita Rao) or 12-character `sha_user_key`.
  - **Quick Actions:** Jump to the Seed Shopping App (`/shop`) or reset both SQLite databases back to the deterministic seed state (`Reset Seed Data`).
- **Four Live KPI Cards:** Active Consents (`X / 5 Granted`), Blocked App Attempts (`403` rejections), Mapped Storage Layers (`2 Layers Active` / `Erased & Certified`), and Security Incidents (`0 Open` / `Flagged`).

### 2. Three-Tab Workspace
- **Consent (`Tab 1`):**
  - Five independent data-field + purpose toggles (`email` Order Updates, `email` Marketing & Promos, `phone` Delivery Coordination, `phone` Marketing Calls, `location` Product Recommendations) with bilingual labels.
  - Live **Recent Blocked App Attempts** feed recording `403 BLOCKED` rejections enforced against `/shop`.
  - **Tamper-Evident SHA-256 Hash Chain Ledger:** Append-only audit table with **Verify Chain**, **Simulate Tamper**, copyable hashes, and live integrity status banner.
- **Erasure (`Tab 2`):**
  - **Live Two-Layer Data Lineage Map** showing live records from:
    - *Layer 1 — Relational SQL Database* (`users` PII overwritten with `[ERASED]`, `orders.user_id` anonymized to `ERASED_user_402` while financial totals like `₹2,499` remain intact).
    - *Layer 2 — Profile Document Store* (`user_profiles` document fields `location_history`, `preferences`, `device_info`, and `marketing_tags` wiped to `WIPED / NULL`).
  - **Erase Personal Data Now** (`ON_DEMAND`) and **Simulate +30 Days Retention Expiry** (`RETENTION_EXPIRY`, logging a simulated 7-day advance notice prior to automated erasure).
  - Verifiable **Erasure Certificate** stamped `GUIDANCE ONLY` with certificate ID, layers cleared, fields erased, retained anonymized records summary, full SHA-256 proof hash, explicit limitations notice, and certificate history.
- **Incidents (`Tab 3`):**
  - Trigger **Simulate Bulk Export (120 Users)** to run the live detection rule (`> 50` records in 60 seconds).
  - **Blast-Radius Scoping:** Total affected count (`120`) with searchable subject list highlighting `user_402`, exposed fields (`name`, `email`, `phone`), safe/unexposed fields (`password_hash`, `payment_token`, `order_amounts`), and containment action.
  - **Dual Automated Outputs:** Bilingual **Plain-Language User Alert** (`English` / `ಕನ್ನಡ`) and a **Regulator Incident Report Draft** (formatted view + copyable raw JSON view), stamped `DRAFT — GUIDANCE ONLY`.
  - **Live Access & Export Audit Log Table** showing every logged API read and export.

### 3. Integrated Seed Shopping App (`/shop`)
- Displays Sunita's (`user_402`) **Handwoven Silk Dress (Emerald)** order (`ORD-90421`, `₹2,499`).
- Provides live enforcement test triggers wired to ConsentOS:
  - **Send Promo Email** (`POST /api/app/send-promo`)
  - **Send Order Update** (`POST /api/app/send-order-update`)
  - **Fetch Recommendations** (`POST /api/app/recommend`)
  - **Simulate Bulk Export (120)** (`POST /api/app/export-users`)

---

## Architecture & Persistence

The app runs on **React 19 + Vite + Tailwind CSS v4** with an **Express** backend (`server.ts`) mounting Vite middleware in development and serving static builds in production.

Data persists to two on-disk SQLite databases created automatically under `./data/`:

| Database File | Tables | Purpose |
| :--- | :--- | :--- |
| `data/shop_layer.db` | `users`, `orders`, `user_profiles` | Layer 1 relational SQL tables (120 seeded users) and Layer 2 JSON profile document store. |
| `data/governance_ledger.db` | `consents`, `audit_chain`, `blocked_attempts`, `erasure_certificates`, `retention_notices`, `access_logs`, `incidents` | Consent state, SHA-256 hash chain, enforcement logs, certificates, notices, access logs, and breach incidents. |

---

## Project Structure

```text
├── server.ts                              # Express server, API routes, Vite middleware
├── server/
│   └── db.ts                              # Dual SQLite schema, seeding, SHA-256 chain helpers
├── src/
│   ├── App.tsx                            # History API routing (/dashboard, /shop)
│   ├── index.css                          # Tailwind v4 theme fonts & scrollbar styles
│   ├── lib/
│   │   └── privacy.ts                     # PII masking, INR/date formatters, EN/KN copy
│   ├── types/
│   │   └── governance.ts                  # Shared TypeScript interfaces
│   └── components/
│       ├── dashboard/
│       │   ├── DashboardPage.tsx          # Main dashboard container & API handlers
│       │   ├── DashboardHeader.tsx        # Brand bar, guidance banner, mask/lang/lookup controls
│       │   ├── KpiCards.tsx               # Live 4-card governance summary
│       │   ├── ConsentTab.tsx             # Granular toggles, blocked feed, hash ledger
│       │   ├── ErasureTab.tsx             # Two-layer lineage, erasure controls, certificate
│       │   └── IncidentsTab.tsx           # Blast radius, EN/KN alert, draft report, access logs
│       └── shop/
│           └── SeedShopPage.tsx           # SilkThread Store demo app (/shop)
├── index.html
├── metadata.json
├── package.json
└── vite.config.ts
```

---

## API Reference

### Governance Endpoints
| Method & Path | Description |
| :--- | :--- |
| `GET /api/governance/state?query=...` | Returns full live state for a `user_id` or `sha_user_key` (defaults to `user_402`), plus KPIs, ledger, certificates, incidents, and access logs. |
| `POST /api/governance/consent` | Updates a single `(userId, field, purposeKey)` consent to `GRANTED` or `WITHDRAWN` and appends a SHA-256 hash-linked entry to `audit_chain`. |
| `GET /api/governance/verify-chain` | Recomputes every SHA-256 hash and `prev_hash` link across `audit_chain`. |
| `POST /api/governance/tamper-chain` | Modifies an existing ledger entry directly in SQLite to demonstrate live tamper detection. |
| `POST /api/governance/erasure` | Performs atomic two-layer erasure (`ON_DEMAND` or `RETENTION_EXPIRY`), anonymizes `orders.user_id`, withdraws consents, and issues an Erasure Certificate. |
| `POST /api/governance/retention` | Logs a simulated 7-day advance notice (+30 days elapsed) and triggers automatic two-layer retention erasure. |
| `POST /api/governance/reset` | Resets both SQLite databases back to the clean 120-user seed state with an intact hash chain. |

### Seed Shopping App Endpoints
| Method & Path | Description |
| :--- | :--- |
| `POST /api/app/send-promo` | Checks `email : marketing_promos` consent. Rejects with `403 BLOCKED` and logs to `blocked_attempts` when withdrawn or erased. |
| `POST /api/app/send-order-update` | Checks `email : order_updates` consent before sending. |
| `POST /api/app/recommend` | Checks `location : product_recommendations` consent before reading profile location history. |
| `POST /api/app/export-users` | Simulates a bulk export of 120 customer contact rows (`name`, `email`, `phone`), logs to `access_logs`, and auto-creates a scoped breach incident. |

---

## Running Locally

**Prerequisites:** Node.js `22.5+` (uses built-in `node:sqlite`).

```bash
# Install dependencies
npm install

# Start development server (Express + Vite on http://localhost:3000)
npm run dev

# Type-check
npm run lint

# Build frontend for production
npm run build

# Start production server (serves dist/ + API routes on port 3000)
NODE_ENV=production npm start
```

---

## Quick Demo Walkthrough

1. Open `/dashboard` — inspect `user_402` (Sunita Rao) with PII masked by default. Toggle **Revealed** or switch to **ಕನ್ನಡ**.
2. In the **Consent** tab, withdraw `email : Marketing & Promos` and watch a new SHA-256 entry append to the ledger.
3. Click **Seed Shopping App (`/shop`)**, press **Send Promo Email**, and verify the `403 BLOCKED` rejection. Return to `/dashboard` to see the updated **Blocked App Attempts** count and feed.
4. Click **Simulate Tamper**, then **Verify Chain** to see the exact broken entry ID flagged in red.
5. Open the **Erasure** tab and run **Simulate +30 Days Retention Expiry** or **Erase Personal Data Now** — Layer 1 PII becomes `[ERASED]`, `orders` keep `₹2,499` under `ERASED_user_402`, Layer 2 turns `WIPED / NULL`, and the Erasure Certificate renders below.
6. Open the **Incidents** tab and click **Simulate Bulk Export (120 Users)** to inspect the blast radius, bilingual plain-language alert, and draft regulator JSON report.
7. Click **Reset Seed Data** in the header anytime to restore the initial demo state.
