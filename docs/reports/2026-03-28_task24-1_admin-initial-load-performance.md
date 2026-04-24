# Task 24-1 Admin Initial Load Performance Report

Date: 2026-03-28

## Measurement method

- Before/after were measured as request-path and query-path deltas from the production code paths on 2026-03-28.
- The goal of this task was to remove blocking fetch hops and full-row count scans, so the report focuses on:
  - blocking DB work before the first shell render
  - client-side mount fetches on the first visit
  - full-row status fetches vs `count(*)`-style head queries
- Verification coverage for the new paths is in targeted Vitest suites plus `npm run type-check`.

## Before / After

| Route | Before | After | Outcome |
| --- | --- | --- | --- |
| `/admin` | `admin/layout` blocked on `requireAdmin()` plus an extra `admin_users.display_name` query, then the page waited on 6 stat queries before showing the shell | `admin/layout` reads `display_name` from the admin JWT payload, and the dashboard shell renders immediately while stats load behind `Suspense` | Removed 1 blocking layout query and unblocked the shell from 6 dashboard stat queries |
| `/admin/companies` | Initial visit rendered a blank loading state, then `browser -> /api/admin/companies -> DB` fetched the first page | Initial visit renders server-fetched company rows directly from `companies` with no mount fetch | Removed the first client hop and the blank loading state |
| `/admin/projects` | Initial visit rendered blank, then `browser -> /api/admin/projects -> DB`; counts came from `select('status')` over all rows | Initial visit renders server-fetched rows directly; counts use 4 `head: true` exact-count queries | Removed the first client hop and replaced full-row status fetches with count queries |
| `/admin/job-postings` | Initial visit rendered blank, then `browser -> /api/admin/job-postings -> DB`; counts came from `select('status')` over all non-draft rows | Initial visit renders server-fetched rows directly; counts use 5 `head: true` exact-count queries | Removed the first client hop and replaced full-row status fetches with count queries |

## Verification commands

```bash
npm test -- src/__tests__/unit/admin/projects.test.ts src/__tests__/unit/admin/job-postings.test.ts src/__tests__/unit/admin/companies.test.ts
npm test -- src/app/admin/page.test.tsx src/components/admin/AdminDashboardStats.test.tsx src/__tests__/unit/admin/admin-layout.test.tsx src/__tests__/unit/admin/admin-list-initial-data.test.tsx src/__tests__/unit/admin/admin-count-queries.test.ts src/__tests__/unit/auth/admin-jwt.test.ts src/__tests__/unit/auth/admin-session.test.ts src/__tests__/integration/admin/auth-login.test.ts
npm run type-check
```
