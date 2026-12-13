# Supplier Check

**Verify before you transact. Track until you get paid.**

B2B SaaS platform for Indian MSMEs to verify counterparty GST registration & filing signals before extending credit, track invoices & partial payments, and send user-approved payment reminders.

## Monorepo Structure

- `packages/shared` — Shared Zod schemas, GSTIN checksum validator, RBAC/audit constants, and TypeScript types
- `apps/api` — Node.js + Express + TypeScript REST API, MySQL 8 migrations, session auth, RBAC, and audit logging
- `apps/web` — React + TypeScript + Vite web application

## Local Development Setup

1. Copy environment variables:
   ```powershell
   Copy-Item .env.example .env
   ```
2. Start MySQL 8 (if using Docker):
   ```powershell
   docker compose up -d
   ```
3. Install dependencies & build shared package:
   ```powershell
   npm install
   npm run build --workspace=@supplier-check/shared
   ```
4. Run database migrations and optional dev seed:
   ```powershell
   npm run migrate
   npm run seed
   ```
5. Start API and Web dev servers:
   ```powershell
   npm run dev:api
   npm run dev:web
   ```

## Verification Commands

- `npm run typecheck` — TypeScript check across all workspaces
- `npm run test` — Run unit, auth, RBAC, and tenant-isolation tests
- `npm run build` — Production build for `shared`, `api`, and `web`
