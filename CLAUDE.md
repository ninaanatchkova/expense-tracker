# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm run dev`: Vite dev server on http://localhost:5173
- `npm run build`: type-check (`vue-tsc --build`) and production build, run in parallel
- `npm run type-check`: type-check only
- `npm run lint`: oxlint, then ESLint. **Both run with `--fix` and change files.**
- `npm run format`: Prettier on `src/`

**No tests for now.** Unit and E2E tests were removed on purpose while the core features are built. Don't add tests when building features; they'll be added once the core functionality is set. The Vitest and Playwright setups (`vitest.config.ts`, `tsconfig.vitest.json`, `playwright.config.ts`) are kept for when they come back.

## Architecture

Vue 3 (`<script setup>` + TypeScript), Pinia, and vue-router. The `@/` alias points to `src/`.

Data flows in one direction: **views/components → `useExpensesStore` (`src/stores/expenses.ts`) → `ExpenseStorage` interface (`src/storage/types.ts`)**. Components never talk to storage directly.

- **Storage is pluggable.** `getExpenseStorage()` (`src/storage/index.ts`) returns IndexedDB when it is available, and in-memory storage otherwise. `setExpenseStorage()` swaps the backend. A future sync backend would use it too. Any new persistence method must be added to the interface *and* to both `indexedDbStorage.ts` and `memoryStorage.ts`.
- **IndexedDB schema migrations** are in `openDatabase` in `indexedDbStorage.ts`. To change the schema, bump `DB_VERSION` and add an `if (event.oldVersion < N)` block. Migrations must not bump `updatedAt`.
- **Sync-ready records.** Deletes are soft: `deletedAt` is set and the record is kept as a tombstone. `updatedAt` is bumped on every user change, including delete and restore (undo). `changedSince()` exists for a future sync backend (e.g. CloudKit). Keep these rules intact.
- **Money is integer minor units (cents) everywhere.** Never use floats. `src/utils/money.ts` parses user input with `parseAmount` and formats it with `formatAmount`. The number of fraction digits depends on the currency (`minorDigits`).
- **Dates** are stored as local wall-clock strings: `date` is `YYYY-MM-DD` and `time` is `HH:mm`. They are not timestamps.
- **The store validates and normalises.** `assertValid` and `clean` trim names, de-duplicate categories case-insensitively, and drop breakdown lines whose category isn't one of the expense's. After each mutation, the store reloads the list from storage. It does not patch it in place.
- **Price histories** (`src/storage/priceHistory.ts`) are derived data. They are stored per product key (the trimmed, lowercased name) and rebuilt from all expenses by `syncPrices` after each add, update, remove or restore. They are never edited directly.
- Breakdowns (`categoryAmounts`, `products`) are optional and may cover only part of an expense's total.

`src/stores/counter.ts` is unused code left over from the project template.
