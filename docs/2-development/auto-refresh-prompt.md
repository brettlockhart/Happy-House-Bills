---

**You are working on TallyDuo (Happy House Bills) — a Nuxt 4 + Convex + Better Auth expense tracking app for couples.**

**Task:** Convert one-shot Convex queries to live subscriptions for auto-refresh, eliminating manual "Refresh" buttons.

**Context:**
The app uses `convex-vue` which provides two patterns for reading data:
1. **`useConvexQuery(api.ref, () => args)`** — live reactive subscription. Returns `{ data }` ref that auto-upmates when the database changes. Already used in `index.vue`, `partner.vue`, `settings.vue`.
2. **`convexClient.query(api.ref, args)`** — one-shot fetch. Returns a Promise. Used in `admin.vue` (12 queries) and `billing.vue` (1 query). Requires manual refresh buttons.

**Goal:** Convert all `convexClient.query()` calls in `admin.vue` to `useConvexQuery()` subscriptions so the admin page auto-refreshes when data changes in the DB. Remove the manual "Refresh" buttons. Then do the same for `billing.vue`.

**Key files to read first:**
- `app/pages/internal/admin.vue` — 12 one-shot queries in `loadData()` function (lines ~302-318), with manual Refresh buttons on each tab
- `app/pages/billing.vue` — 1 one-shot query in `loadStorage()` (line ~107)
- `app/pages/index.vue` — example of `useConvexQuery` usage pattern (line 51)
- `app/pages/settings.vue` — example of multiple `useConvexQuery` calls (lines 87, 452, 463)
- `__tests__/pages/admin.test.ts` — 25 tests, must keep passing. The mocks use `vi.mock("convex-vue", () => ({ useConvexClient: () => ({ query: mockQuery, mutation: mockMutation }) }))`. You'll need to add `useConvexQuery` to this mock.

**Implementation details:**

1. **Admin page (`app/pages/internal/admin.vue`):**
   - Replace the `loadData()` function's 12 `convexClient.query()` calls with `useConvexQuery()` subscriptions at the top of the `<script setup>`.
   - Each `useConvexQuery` takes the API ref and a function returning the args object: `useConvexQuery(api.admin.listUsers, () => ({ sessionToken: sessionToken.value ?? "" }))`.
   - The return value is `{ data: Ref<T | null>, isLoading: Ref<boolean>, error: Ref<Error | null> }`.
   - Create computed properties that derive from the `.data` refs (e.g., `const users = computed(() => usersQuery.data.value ?? [])`).
   - Remove the `loading` ref and the `loadData()` function. Use the `isLoading` from the queries (or a combined `computed` of all query loading states) for the skeleton loading state.
   - Keep the `error` ref for mutation errors, but also surface query errors.
   - Remove all manual "Refresh" buttons (5 instances: overview, users, security, OCR, health tabs).
   - Keep the `onMounted` hook only for things that aren't queries (e.g., nothing if all queries are subscriptions).
   - The `systemHealth` query should also be a subscription. Keep the `systemHealthLoading` state for the health tab's refresh button (or remove it if it's a subscription now).
   - Mutations (`convexClient.mutation()`) stay as-is — they're one-shot by nature. After a mutation succeeds, the subscriptions will auto-update the data.
   - Remove `toast` notifications that said "Action completed successfully" after mutations — the auto-refresh makes the result visible immediately. Keep error toasts.

2. **Billing page (`app/pages/billing.vue`):**
   - Convert `loadStorage()`'s `convexClient.query()` to `useConvexQuery()`.
   - The billing page also has a `refresh()` function that loads subscription data via Convex — check if that's also a one-shot query and convert if so.

3. **Tests (`__tests__/pages/admin.test.ts`):**
   - Update the `vi.mock("convex-vue", ...)` to include `useConvexQuery`:
     ```typescript
     vi.mock("convex-vue", () => ({
       useConvexClient: () => ({ query: mockQuery, mutation: mockMutation }),
       useConvexQuery: (ref: { _name: string }, _argsFn: () => unknown) => {
         // Return reactive data based on mockQuery implementation
         const data = ref(null);
         const isLoading = ref(false);
         // Call mockQuery to get the data
         mockQuery(ref).then((result) => { data.value = result; });
         return { data, isLoading, error: ref(null) };
       },
     }));
     ```
   - Or better: use a synchronous mock that returns pre-populated data immediately.
   - Remove tests that check for the "Refresh" button if any exist.
   - All 25 existing tests should still pass with the new mock pattern.

4. **Do NOT:**
   - Modify `convex/*.ts` files — this is frontend-only.
   - Modify `app/pages/index.vue`, `app/pages/partner.vue`, or `app/pages/settings.vue` — they already use `useConvexQuery`.
   - Use any external library.
   - Commit or push unless explicitly asked.

**After implementation:**
- Run `npm run lint` (0 errors required)
- Run `npx vitest run` (0 failures required)
- Run `npm run docs:lint` (0 errors required)
- Do NOT commit. Leave changes in the working tree for review.

**Expected outcome:** Admin page and billing page auto-refresh when data changes in the database. No manual "Refresh" buttons. All tests pass, lint clean, docs:lint clean.

**Other pages that already have auto-refresh (for reference — do NOT modify):**
- `app/pages/index.vue` — uses `useConvexQuery` for `getOrgDetails`
- `app/pages/partner.vue` — uses `useConvexQuery` for `getSplitSettings`
- `app/pages/settings.vue` — uses `useConvexQuery` for `getOrgDetails`, `getSplitSettings`, membership prefs

**Pages that do NOT need auto-refresh (leave as-is):**
- `app/pages/reset-password.vue` — one-shot mutation page, no data display
- `app/pages/verify-email.vue` — one-shot verification page, no data display
