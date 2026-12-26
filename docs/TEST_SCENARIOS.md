# Vyact Test Inventory

Generated from passing Vitest assertion results by `node scripts/test-inventory.mjs --update`.
Do not hand-edit counts or file rows. Full expanded test names: [UNIT_TEST_INVENTORY.json](UNIT_TEST_INVENTORY.json).
CI runs both apps, rejects failures/skips/empty collections/unclassified files, and compares the generated inventory.
Raw results with execution timestamps are uploaded as CI artifacts under `test-results/`.

## 1. Meaning

- **available**: exposed by current source; not a production deployment assertion.
- **conditional**: needs cloud, authorization, configuration or channel activation.
- **infrastructure**: implemented/tested but not connected to a current user entrypoint.
- **unit / contract-unit**: real production logic, external I/O mocked where applicable.
- **store / storage / SQL / handler integration**: multiple real modules; PGlite is a focused schema, not full Supabase RLS. Handler tests stub DB/provider transport.
- Counts are expanded executable cases, not unique user journeys, assertions, code coverage percentages or release approval.

## 2. Scope and Maintenance

Both runners discover `src/**/*.test.{ts,tsx}`, including component tests and unnumbered/parameterized titles.
Classifications and owning functions live in [test-inventory-config.mjs](../scripts/test-inventory-config.mjs).
The optional paid provider smoke (`npm --prefix react run test:live`) is excluded from default CI and these counts.
Goals/Tax pages are removed; Saved Views is hidden. Shared math, legacy-row compatibility and removal guards remain valuable tests, not proof of those modules being live.
Learned ingestion tests remain in the infrastructure bucket; they do not imply SMS/receipt automation is connected.
Browser and real-cloud execution are separate lanes and are NOT included in Vitest totals.

## 3. Coverage Summary

**1916 passing deterministic cases in 221 files. Zero failed, skipped or TODO cases at generation.**

| App | Layer | Availability | Cases |
|---|---|---|---:|
| admin | contract-unit | conditional | 5 |
| admin | unit | available | 40 |
| admin | unit | conditional | 15 |
| react | contract-unit | available | 154 |
| react | contract-unit | conditional | 156 |
| react | handler-integration | conditional | 118 |
| react | sql-integration | available | 6 |
| react | sql-integration | conditional | 213 |
| react | storage-integration | available | 28 |
| react | store-integration | available | 77 |
| react | store-integration | conditional | 44 |
| react | unit | available | 620 |
| react | unit | conditional | 438 |
| react | unit | infrastructure | 2 |

### Executed Files

| File | Feature | Layer | Availability | Cases |
|---|---|---|---|---:|
| [admin/src/lib/__tests__/adm03AuditFeed.test.ts](../admin/src/lib/__tests__/adm03AuditFeed.test.ts) | Admin audit without values | unit | available | 3 |
| [admin/src/lib/__tests__/brand17.test.ts](../admin/src/lib/__tests__/brand17.test.ts) | Admin brand and facts (v1.7.0) | unit | available | 7 |
| [admin/src/lib/__tests__/contentApi.test.ts](../admin/src/lib/__tests__/contentApi.test.ts) | Admin content and permissions | unit | conditional | 11 |
| [admin/src/lib/__tests__/contentWorkflow.test.ts](../admin/src/lib/__tests__/contentWorkflow.test.ts) | Admin publication | contract-unit | conditional | 5 |
| [admin/src/lib/__tests__/q3bAdminPages.test.ts](../admin/src/lib/__tests__/q3bAdminPages.test.ts) | Admin pages on the server tiers (Q3b) | unit | available | 8 |
| [admin/src/lib/__tests__/q4HealthPage.test.ts](../admin/src/lib/__tests__/q4HealthPage.test.ts) | Admin Health page (Q4) | unit | available | 4 |
| [admin/src/lib/__tests__/q7PipLimitsAudit.test.ts](../admin/src/lib/__tests__/q7PipLimitsAudit.test.ts) | Pip's limits in Staff actions (Q7) | unit | available | 1 |
| [admin/src/lib/__tests__/roleGating.test.ts](../admin/src/lib/__tests__/roleGating.test.ts) | Admin content and permissions | unit | conditional | 4 |
| [admin/src/lib/__tests__/v182Review.test.ts](../admin/src/lib/__tests__/v182Review.test.ts) | Admin review fixes (v1.8.2) | unit | available | 5 |
| [admin/src/lib/__tests__/v18Review.test.ts](../admin/src/lib/__tests__/v18Review.test.ts) | Admin review fixes (v1.8.0) | unit | available | 6 |
| [admin/src/lib/__tests__/w8cAdminFixes.test.ts](../admin/src/lib/__tests__/w8cAdminFixes.test.ts) | Admin fixes (W8c) | unit | available | 6 |
| [react/src/components/ui/__tests__/estimatedTag.test.ts](../react/src/components/ui/__tests__/estimatedTag.test.ts) | Estimate provenance | unit | available | 5 |
| [react/src/lib/__tests__/a1AuroraFoundations.test.ts](../react/src/lib/__tests__/a1AuroraFoundations.test.ts) | Aurora 4.0 foundations (A1) | contract-unit | available | 14 |
| [react/src/lib/__tests__/a2AuroraShell.test.tsx](../react/src/lib/__tests__/a2AuroraShell.test.tsx) | Aurora 4.0 app shell (A2) | contract-unit | available | 8 |
| [react/src/lib/__tests__/a3AuroraConfirmations.test.ts](../react/src/lib/__tests__/a3AuroraConfirmations.test.ts) | Aurora 4.0 confirmations and undo (A3) | contract-unit | available | 9 |
| [react/src/lib/__tests__/a4AuroraStates.test.tsx](../react/src/lib/__tests__/a4AuroraStates.test.tsx) | Aurora 4.0 states and first run (A4) | contract-unit | available | 7 |
| [react/src/lib/__tests__/a5AuroraPages.test.tsx](../react/src/lib/__tests__/a5AuroraPages.test.tsx) | Aurora 4.0 Plan and Track pages (A5) | contract-unit | available | 11 |
| [react/src/lib/__tests__/a6AuroraForms.test.tsx](../react/src/lib/__tests__/a6AuroraForms.test.tsx) | Aurora 4.0 forms and onboarding (A6) | contract-unit | available | 13 |
| [react/src/lib/__tests__/a7AuroraInsightsPip.test.tsx](../react/src/lib/__tests__/a7AuroraInsightsPip.test.tsx) | Aurora 4.0 Insights, Pip, Households, Settings (A7) | contract-unit | available | 15 |
| [react/src/lib/__tests__/a8AuroraPublic.test.tsx](../react/src/lib/__tests__/a8AuroraPublic.test.tsx) | Aurora 4.0 public pages (A8) | contract-unit | available | 7 |
| [react/src/lib/__tests__/accountDeletionHandler.test.ts](../react/src/lib/__tests__/accountDeletionHandler.test.ts) | Account deletion handler | handler-integration | conditional | 5 |
| [react/src/lib/__tests__/accountPatchSafety.test.ts](../react/src/lib/__tests__/accountPatchSafety.test.ts) | Cloud adapter contracts | contract-unit | conditional | 6 |
| [react/src/lib/__tests__/accountPurgeSql.test.ts](../react/src/lib/__tests__/accountPurgeSql.test.ts) | Account purge and retention SQL | sql-integration | conditional | 6 |
| [react/src/lib/__tests__/accountsView.test.ts](../react/src/lib/__tests__/accountsView.test.ts) | Accounts | unit | available | 21 |
| [react/src/lib/__tests__/adminActivityFeedSql.test.ts](../react/src/lib/__tests__/adminActivityFeedSql.test.ts) | Admin activity feed SQL | sql-integration | conditional | 7 |
| [react/src/lib/__tests__/adminHonestCountsSql.test.ts](../react/src/lib/__tests__/adminHonestCountsSql.test.ts) | Staff console counts (admin v1.8.0) | sql-integration | available | 6 |
| [react/src/lib/__tests__/affordabilityBudgetFirst.test.ts](../react/src/lib/__tests__/affordabilityBudgetFirst.test.ts) | Ask Vyact | unit | conditional | 9 |
| [react/src/lib/__tests__/agentBedrock.test.ts](../react/src/lib/__tests__/agentBedrock.test.ts) | Ask Vyact | unit | conditional | 10 |
| [react/src/lib/__tests__/agentRouter.test.ts](../react/src/lib/__tests__/agentRouter.test.ts) | Ask Vyact | unit | conditional | 16 |
| [react/src/lib/__tests__/agentRouterContract.test.ts](../react/src/lib/__tests__/agentRouterContract.test.ts) | Ask Vyact | unit | conditional | 22 |
| [react/src/lib/__tests__/aiFeedback.test.ts](../react/src/lib/__tests__/aiFeedback.test.ts) | Pip answer feedback | unit | available | 3 |
| [react/src/lib/__tests__/aiUsageSourceSql.test.ts](../react/src/lib/__tests__/aiUsageSourceSql.test.ts) | AI usage metering SQL | sql-integration | conditional | 4 |
| [react/src/lib/__tests__/aiUsageSummarySql.test.ts](../react/src/lib/__tests__/aiUsageSummarySql.test.ts) | AI usage metering SQL | sql-integration | conditional | 2 |
| [react/src/lib/__tests__/appGuards.test.ts](../react/src/lib/__tests__/appGuards.test.ts) | App guardrails (T5b) | store-integration | available | 7 |
| [react/src/lib/__tests__/askVyact.test.ts](../react/src/lib/__tests__/askVyact.test.ts) | Ask Vyact | unit | conditional | 30 |
| [react/src/lib/__tests__/askVyactContract.test.ts](../react/src/lib/__tests__/askVyactContract.test.ts) | Ask Vyact | unit | conditional | 9 |
| [react/src/lib/__tests__/askVyactExamples.test.ts](../react/src/lib/__tests__/askVyactExamples.test.ts) | Reports and Ask guidance | unit | available | 3 |
| [react/src/lib/__tests__/askVyactFacts.test.ts](../react/src/lib/__tests__/askVyactFacts.test.ts) | Ask Vyact | unit | conditional | 67 |
| [react/src/lib/__tests__/assetStaleness.test.ts](../react/src/lib/__tests__/assetStaleness.test.ts) | Net worth history | unit | available | 4 |
| [react/src/lib/__tests__/assistantCore.test.ts](../react/src/lib/__tests__/assistantCore.test.ts) | Ask Vyact on the server | unit | conditional | 3 |
| [react/src/lib/__tests__/authTransport.test.ts](../react/src/lib/__tests__/authTransport.test.ts) | Authentication and invitations | contract-unit | conditional | 3 |
| [react/src/lib/__tests__/authzMatrixSql.test.ts](../react/src/lib/__tests__/authzMatrixSql.test.ts) | Who can read and change what (Q2) | sql-integration | conditional | 9 |
| [react/src/lib/__tests__/billCalendar.test.ts](../react/src/lib/__tests__/billCalendar.test.ts) | Recurring and budgets | unit | available | 5 |
| [react/src/lib/__tests__/billCardsAndSigns.test.ts](../react/src/lib/__tests__/billCardsAndSigns.test.ts) | Bill cards and signed figures | store-integration | available | 3 |
| [react/src/lib/__tests__/budgetForecast.test.ts](../react/src/lib/__tests__/budgetForecast.test.ts) | Budget forecast | unit | available | 7 |
| [react/src/lib/__tests__/budgetOrdering.test.ts](../react/src/lib/__tests__/budgetOrdering.test.ts) | Recurring and budgets | unit | available | 13 |
| [react/src/lib/__tests__/budgetSuggest.test.ts](../react/src/lib/__tests__/budgetSuggest.test.ts) | Budget suggestion | unit | available | 4 |
| [react/src/lib/__tests__/budgetTrends.test.ts](../react/src/lib/__tests__/budgetTrends.test.ts) | Reports consultation | unit | available | 4 |
| [react/src/lib/__tests__/cacheBoundary.test.ts](../react/src/lib/__tests__/cacheBoundary.test.ts) | Storage and synchronization | storage-integration | available | 2 |
| [react/src/lib/__tests__/cacheInvalidation.test.ts](../react/src/lib/__tests__/cacheInvalidation.test.ts) | Storage and synchronization | storage-integration | available | 9 |
| [react/src/lib/__tests__/calculations.test.ts](../react/src/lib/__tests__/calculations.test.ts) | Money model | unit | available | 16 |
| [react/src/lib/__tests__/categoryModel.test.ts](../react/src/lib/__tests__/categoryModel.test.ts) | Categories and ordering | unit | available | 8 |
| [react/src/lib/__tests__/categoryOptions.test.ts](../react/src/lib/__tests__/categoryOptions.test.ts) | Navigation and category selection | unit | available | 4 |
| [react/src/lib/__tests__/chunkRecovery.test.ts](../react/src/lib/__tests__/chunkRecovery.test.ts) | Frontend guards (W6) | unit | available | 3 |
| [react/src/lib/__tests__/cloudTransport.test.ts](../react/src/lib/__tests__/cloudTransport.test.ts) | Cloud adapter contracts | contract-unit | conditional | 8 |
| [react/src/lib/__tests__/consentConfirmedEmailSql.test.ts](../react/src/lib/__tests__/consentConfirmedEmailSql.test.ts) | Consent and confirmed-email splits SQL (T4a) | sql-integration | conditional | 3 |
| [react/src/lib/__tests__/cronProjectUrlSql.test.ts](../react/src/lib/__tests__/cronProjectUrlSql.test.ts) | Scheduled jobs call their own project (T5d) | sql-integration | conditional | 4 |
| [react/src/lib/__tests__/dashboardPresentation.test.tsx](../react/src/lib/__tests__/dashboardPresentation.test.tsx) | Dashboard MVP presentation | contract-unit | available | 2 |
| [react/src/lib/__tests__/demoSeed.test.ts](../react/src/lib/__tests__/demoSeed.test.ts) | First-run demo household | unit | available | 2 |
| [react/src/lib/__tests__/emiHandoffPulse.test.ts](../react/src/lib/__tests__/emiHandoffPulse.test.ts) | EMI hand-off and Pulse archived | unit | available | 11 |
| [react/src/lib/__tests__/eraseHouseholdSql.test.ts](../react/src/lib/__tests__/eraseHouseholdSql.test.ts) | Household erase SQL | sql-integration | conditional | 8 |
| [react/src/lib/__tests__/essentialRunway.test.ts](../react/src/lib/__tests__/essentialRunway.test.ts) | Reports consultation | unit | available | 4 |
| [react/src/lib/__tests__/exclusive.test.ts](../react/src/lib/__tests__/exclusive.test.ts) | Frontend guards (W6) | unit | available | 2 |
| [react/src/lib/__tests__/f1SetAside.test.ts](../react/src/lib/__tests__/f1SetAside.test.ts) | Accounts | unit | available | 43 |
| [react/src/lib/__tests__/faults.test.ts](../react/src/lib/__tests__/faults.test.ts) | Permissions and faults | unit | available | 3 |
| [react/src/lib/__tests__/fcmSend.test.ts](../react/src/lib/__tests__/fcmSend.test.ts) | Firebase Cloud Messaging sender (T4d) | contract-unit | available | 5 |
| [react/src/lib/__tests__/featureOutputs.test.ts](../react/src/lib/__tests__/featureOutputs.test.ts) | Reports, Planner, Insights, notifications | unit | available | 6 |
| [react/src/lib/__tests__/format.test.ts](../react/src/lib/__tests__/format.test.ts) | Formatting and structured content | unit | available | 11 |
| [react/src/lib/__tests__/formRoutes.test.ts](../react/src/lib/__tests__/formRoutes.test.ts) | Navigation and category selection | unit | available | 3 |
| [react/src/lib/__tests__/funnelAnalytics.test.ts](../react/src/lib/__tests__/funnelAnalytics.test.ts) | Marketing funnel and auth landing | unit | available | 6 |
| [react/src/lib/__tests__/fxCentralization.test.ts](../react/src/lib/__tests__/fxCentralization.test.ts) | Money model | unit | available | 2 |
| [react/src/lib/__tests__/gatewayWorkflow.test.ts](../react/src/lib/__tests__/gatewayWorkflow.test.ts) | Ask gateway | handler-integration | conditional | 19 |
| [react/src/lib/__tests__/googleIdToken15501.test.ts](../react/src/lib/__tests__/googleIdToken15501.test.ts) | Marketing funnel and auth landing | unit | available | 16 |
| [react/src/lib/__tests__/helpContent.test.ts](../react/src/lib/__tests__/helpContent.test.ts) | Help and adoption guidance | contract-unit | available | 5 |
| [react/src/lib/__tests__/householdAuthzSql.test.ts](../react/src/lib/__tests__/householdAuthzSql.test.ts) | Household authorization SQL | sql-integration | conditional | 8 |
| [react/src/lib/__tests__/householdJoinSql.test.ts](../react/src/lib/__tests__/householdJoinSql.test.ts) | Household joining SQL (T2a) | sql-integration | conditional | 8 |
| [react/src/lib/__tests__/householdTimezoneSql.test.ts](../react/src/lib/__tests__/householdTimezoneSql.test.ts) | Household time zone SQL | sql-integration | conditional | 2 |
| [react/src/lib/__tests__/householdTypes.test.ts](../react/src/lib/__tests__/householdTypes.test.ts) | Household types | unit | available | 5 |
| [react/src/lib/__tests__/invitationInboxSql.test.ts](../react/src/lib/__tests__/invitationInboxSql.test.ts) | Invitation inbox SQL | sql-integration | conditional | 10 |
| [react/src/lib/__tests__/invitationsInBell.test.ts](../react/src/lib/__tests__/invitationsInBell.test.ts) | Invitations in the bell | unit | available | 8 |
| [react/src/lib/__tests__/inviteEmailHandler.test.ts](../react/src/lib/__tests__/inviteEmailHandler.test.ts) | Invite email handler | handler-integration | conditional | 6 |
| [react/src/lib/__tests__/landingAbTest.test.ts](../react/src/lib/__tests__/landingAbTest.test.ts) | Formatting and structured content | unit | available | 8 |
| [react/src/lib/__tests__/learnJsonLd.test.ts](../react/src/lib/__tests__/learnJsonLd.test.ts) | Formatting and structured content | unit | available | 2 |
| [react/src/lib/__tests__/ledgerIntegritySql.test.ts](../react/src/lib/__tests__/ledgerIntegritySql.test.ts) | Ledger integrity SQL (T2c) | sql-integration | conditional | 9 |
| [react/src/lib/__tests__/ledgerWorkflow.test.ts](../react/src/lib/__tests__/ledgerWorkflow.test.ts) | Ledger and recurring workflows | store-integration | available | 42 |
| [react/src/lib/__tests__/liabilityList.test.ts](../react/src/lib/__tests__/liabilityList.test.ts) | Money screen ratios and liabilities (W6) | unit | available | 2 |
| [react/src/lib/__tests__/loanAutomationSql.test.ts](../react/src/lib/__tests__/loanAutomationSql.test.ts) | Loan automation SQL | sql-integration | conditional | 3 |
| [react/src/lib/__tests__/loanCalendar.test.ts](../react/src/lib/__tests__/loanCalendar.test.ts) | Loan calendar and reminders | unit | available | 3 |
| [react/src/lib/__tests__/loanModelSql.test.ts](../react/src/lib/__tests__/loanModelSql.test.ts) | Loan model SQL | sql-integration | conditional | 9 |
| [react/src/lib/__tests__/loanPayingAccount.test.ts](../react/src/lib/__tests__/loanPayingAccount.test.ts) | Loan paying account (v10.119.0) | store-integration | available | 4 |
| [react/src/lib/__tests__/loanPayingAccountSql.test.ts](../react/src/lib/__tests__/loanPayingAccountSql.test.ts) | Loan paying account SQL (v10.119.0) | sql-integration | conditional | 6 |
| [react/src/lib/__tests__/loanPayment.test.ts](../react/src/lib/__tests__/loanPayment.test.ts) | Cloud adapter contracts | contract-unit | conditional | 6 |
| [react/src/lib/__tests__/loanPaymentWorkflow.test.ts](../react/src/lib/__tests__/loanPaymentWorkflow.test.ts) | Ledger and recurring workflows | store-integration | available | 14 |
| [react/src/lib/__tests__/loanScheduleParity.test.ts](../react/src/lib/__tests__/loanScheduleParity.test.ts) | Loan arithmetic parity | sql-integration | conditional | 2 |
| [react/src/lib/__tests__/migrationReplaySql.test.ts](../react/src/lib/__tests__/migrationReplaySql.test.ts) | Every migration replays (Q2) | sql-integration | conditional | 7 |
| [react/src/lib/__tests__/money.test.ts](../react/src/lib/__tests__/money.test.ts) | Money model | unit | available | 8 |
| [react/src/lib/__tests__/moneyModel.engines.test.ts](../react/src/lib/__tests__/moneyModel.engines.test.ts) | Money model | unit | available | 9 |
| [react/src/lib/__tests__/moneyModel.invariants.test.ts](../react/src/lib/__tests__/moneyModel.invariants.test.ts) | Money model | unit | available | 23 |
| [react/src/lib/__tests__/moneyModel.regression.test.ts](../react/src/lib/__tests__/moneyModel.regression.test.ts) | Money model | unit | available | 6 |
| [react/src/lib/__tests__/namesFollowPerson.test.ts](../react/src/lib/__tests__/namesFollowPerson.test.ts) | Names follow the person | sql-integration | conditional | 5 |
| [react/src/lib/__tests__/nativePush.test.ts](../react/src/lib/__tests__/nativePush.test.ts) | Lock-screen push in the Android app (T4d) | unit | available | 7 |
| [react/src/lib/__tests__/nativePushSql.test.ts](../react/src/lib/__tests__/nativePushSql.test.ts) | Android app phones in the device list SQL (T4d) | sql-integration | conditional | 5 |
| [react/src/lib/__tests__/navigationVisibility.test.ts](../react/src/lib/__tests__/navigationVisibility.test.ts) | Navigation and category selection | unit | available | 3 |
| [react/src/lib/__tests__/netWorthProjection.test.ts](../react/src/lib/__tests__/netWorthProjection.test.ts) | Money model | unit | available | 6 |
| [react/src/lib/__tests__/netWorthSnapshots.test.ts](../react/src/lib/__tests__/netWorthSnapshots.test.ts) | Net worth history | unit | available | 7 |
| [react/src/lib/__tests__/notificationsPushSql.test.ts](../react/src/lib/__tests__/notificationsPushSql.test.ts) | Server notifications and push SQL (T2b-2) | sql-integration | conditional | 6 |
| [react/src/lib/__tests__/notificationWrites.test.ts](../react/src/lib/__tests__/notificationWrites.test.ts) | Notification writes (T2b-1) | unit | available | 2 |
| [react/src/lib/__tests__/onboarding.test.ts](../react/src/lib/__tests__/onboarding.test.ts) | Onboarding | unit | available | 16 |
| [react/src/lib/__tests__/onboardingWiring.test.ts](../react/src/lib/__tests__/onboardingWiring.test.ts) | Onboarding | unit | available | 8 |
| [react/src/lib/__tests__/onboardingWorkflow.test.ts](../react/src/lib/__tests__/onboardingWorkflow.test.ts) | Onboarding | unit | available | 3 |
| [react/src/lib/__tests__/oneCurrencySql.test.ts](../react/src/lib/__tests__/oneCurrencySql.test.ts) | One currency SQL | sql-integration | conditional | 2 |
| [react/src/lib/__tests__/ordering.test.ts](../react/src/lib/__tests__/ordering.test.ts) | Categories and ordering | unit | available | 5 |
| [react/src/lib/__tests__/outbox.test.ts](../react/src/lib/__tests__/outbox.test.ts) | Outbox algorithm | unit | available | 8 |
| [react/src/lib/__tests__/outboxIndexedDb.test.ts](../react/src/lib/__tests__/outboxIndexedDb.test.ts) | Storage and synchronization | storage-integration | available | 5 |
| [react/src/lib/__tests__/pageTitle.test.ts](../react/src/lib/__tests__/pageTitle.test.ts) | Page titles | unit | available | 1 |
| [react/src/lib/__tests__/passwordRecovery.test.ts](../react/src/lib/__tests__/passwordRecovery.test.ts) | Frontend guards (W6) | unit | available | 2 |
| [react/src/lib/__tests__/permissionsRole.test.ts](../react/src/lib/__tests__/permissionsRole.test.ts) | Permissions and faults | unit | available | 4 |
| [react/src/lib/__tests__/personalInsights.test.ts](../react/src/lib/__tests__/personalInsights.test.ts) | Merged personal Insights | unit | available | 10 |
| [react/src/lib/__tests__/pipBillsDebts.test.ts](../react/src/lib/__tests__/pipBillsDebts.test.ts) | Pip confirmed actions | unit | conditional | 7 |
| [react/src/lib/__tests__/pipConfirmedActions.test.ts](../react/src/lib/__tests__/pipConfirmedActions.test.ts) | Pip confirmed actions | unit | conditional | 7 |
| [react/src/lib/__tests__/pipCorrectness.test.ts](../react/src/lib/__tests__/pipCorrectness.test.ts) | Pip correctness | unit | conditional | 11 |
| [react/src/lib/__tests__/pipEditEntry.test.ts](../react/src/lib/__tests__/pipEditEntry.test.ts) | Pip confirmed actions | unit | conditional | 10 |
| [react/src/lib/__tests__/pipEvalFacts.test.ts](../react/src/lib/__tests__/pipEvalFacts.test.ts) | Pip confirmed actions | unit | conditional | 13 |
| [react/src/lib/__tests__/pipEvalFixes.test.ts](../react/src/lib/__tests__/pipEvalFixes.test.ts) | Pip confirmed actions | unit | conditional | 7 |
| [react/src/lib/__tests__/pipGatewayOneTrip.test.ts](../react/src/lib/__tests__/pipGatewayOneTrip.test.ts) | Pip answer timings | unit | conditional | 9 |
| [react/src/lib/__tests__/pipGuard.test.ts](../react/src/lib/__tests__/pipGuard.test.ts) | Pip guard | unit | conditional | 6 |
| [react/src/lib/__tests__/pipLatency.test.ts](../react/src/lib/__tests__/pipLatency.test.ts) | Pip answer timings | unit | conditional | 8 |
| [react/src/lib/__tests__/pipLearnings.test.ts](../react/src/lib/__tests__/pipLearnings.test.ts) | Pip confirmed actions | unit | conditional | 10 |
| [react/src/lib/__tests__/pipMemoryHonesty.test.ts](../react/src/lib/__tests__/pipMemoryHonesty.test.ts) | Pip confirmed actions | unit | conditional | 6 |
| [react/src/lib/__tests__/pipPlanner.test.ts](../react/src/lib/__tests__/pipPlanner.test.ts) | Ask Vyact | unit | conditional | 14 |
| [react/src/lib/__tests__/pipReview1211.test.ts](../react/src/lib/__tests__/pipReview1211.test.ts) | Pip confirmed actions | unit | conditional | 16 |
| [react/src/lib/__tests__/pipSignals.test.ts](../react/src/lib/__tests__/pipSignals.test.ts) | Pip confirmed actions | unit | conditional | 9 |
| [react/src/lib/__tests__/pipThrottleFixes.test.ts](../react/src/lib/__tests__/pipThrottleFixes.test.ts) | Pip confirmed actions | unit | conditional | 7 |
| [react/src/lib/__tests__/pipTranscript.test.ts](../react/src/lib/__tests__/pipTranscript.test.ts) | Pip confirmed actions | unit | conditional | 3 |
| [react/src/lib/__tests__/pipTurnsSql.test.ts](../react/src/lib/__tests__/pipTurnsSql.test.ts) | Pip confirmed actions | unit | conditional | 5 |
| [react/src/lib/__tests__/playReviewPrompt.test.ts](../react/src/lib/__tests__/playReviewPrompt.test.ts) | Play rating prompt (Android app) | unit | conditional | 6 |
| [react/src/lib/__tests__/postAuth.test.ts](../react/src/lib/__tests__/postAuth.test.ts) | Marketing funnel and auth landing | unit | available | 3 |
| [react/src/lib/__tests__/prepareAiCallSql.test.ts](../react/src/lib/__tests__/prepareAiCallSql.test.ts) | AI usage metering SQL | sql-integration | conditional | 15 |
| [react/src/lib/__tests__/privacyCompliance.test.tsx](../react/src/lib/__tests__/privacyCompliance.test.tsx) | Privacy and consent in the app (T4b) | contract-unit | available | 9 |
| [react/src/lib/__tests__/profileName15442.test.ts](../react/src/lib/__tests__/profileName15442.test.ts) | Formatting and structured content | unit | available | 12 |
| [react/src/lib/__tests__/publicPages.test.ts](../react/src/lib/__tests__/publicPages.test.ts) | Formatting and structured content | unit | available | 33 |
| [react/src/lib/__tests__/pulseBudget.test.ts](../react/src/lib/__tests__/pulseBudget.test.ts) | Money model | unit | available | 3 |
| [react/src/lib/__tests__/pulseContentSql.test.ts](../react/src/lib/__tests__/pulseContentSql.test.ts) | Pulse content unpublished SQL | sql-integration | conditional | 2 |
| [react/src/lib/__tests__/pushPrivacy.test.tsx](../react/src/lib/__tests__/pushPrivacy.test.tsx) | Lock-screen details and the Android app (T4c) | contract-unit | available | 4 |
| [react/src/lib/__tests__/q3aDatabaseSql.test.ts](../react/src/lib/__tests__/q3aDatabaseSql.test.ts) | Database fixes from Track Q3a | sql-integration | conditional | 16 |
| [react/src/lib/__tests__/q3bActivityActor.test.ts](../react/src/lib/__tests__/q3bActivityActor.test.ts) | Activity feed actor (Q3b) | unit | available | 1 |
| [react/src/lib/__tests__/q4JobHealthSql.test.ts](../react/src/lib/__tests__/q4JobHealthSql.test.ts) | Job runs and health (Q4) | sql-integration | conditional | 8 |
| [react/src/lib/__tests__/q4Observability.test.ts](../react/src/lib/__tests__/q4Observability.test.ts) | Observability and WhatsApp consent (Q4) | unit | available | 14 |
| [react/src/lib/__tests__/q5AppCorrectness.test.ts](../react/src/lib/__tests__/q5AppCorrectness.test.ts) | App correctness (Q5) | unit | available | 12 |
| [react/src/lib/__tests__/q5ArchiveSql.test.ts](../react/src/lib/__tests__/q5ArchiveSql.test.ts) | Archive at zero (Q5) | sql-integration | conditional | 4 |
| [react/src/lib/__tests__/q6SplitMoney.test.ts](../react/src/lib/__tests__/q6SplitMoney.test.ts) | Split full debit and Owed to you (Q6) | unit | available | 6 |
| [react/src/lib/__tests__/q6SplitSql.test.ts](../react/src/lib/__tests__/q6SplitSql.test.ts) | Split receipts on the server (Q6) | sql-integration | conditional | 4 |
| [react/src/lib/__tests__/q7Pip.test.ts](../react/src/lib/__tests__/q7Pip.test.ts) | Pip's limits, nudges and preferences (Q7) | unit | available | 12 |
| [react/src/lib/__tests__/ratios.test.ts](../react/src/lib/__tests__/ratios.test.ts) | Money screen ratios and liabilities (W6) | unit | available | 2 |
| [react/src/lib/__tests__/recurrenceEngine.test.ts](../react/src/lib/__tests__/recurrenceEngine.test.ts) | Recurring and budgets | unit | available | 5 |
| [react/src/lib/__tests__/recurrenceSchemaSql.test.ts](../react/src/lib/__tests__/recurrenceSchemaSql.test.ts) | Recurrence schema SQL | sql-integration | conditional | 3 |
| [react/src/lib/__tests__/recurrenceServerParity.test.ts](../react/src/lib/__tests__/recurrenceServerParity.test.ts) | Server recurring approval parity | unit | infrastructure | 2 |
| [react/src/lib/__tests__/recurring.test.ts](../react/src/lib/__tests__/recurring.test.ts) | Recurring and budgets | unit | available | 12 |
| [react/src/lib/__tests__/recurringApproval.test.ts](../react/src/lib/__tests__/recurringApproval.test.ts) | Ledger and recurring workflows | store-integration | available | 3 |
| [react/src/lib/__tests__/recurringPostHandler.test.ts](../react/src/lib/__tests__/recurringPostHandler.test.ts) | Server posting job | handler-integration | conditional | 2 |
| [react/src/lib/__tests__/recurringPostSql.test.ts](../react/src/lib/__tests__/recurringPostSql.test.ts) | Server posting SQL | sql-integration | conditional | 3 |
| [react/src/lib/__tests__/reportRange.test.ts](../react/src/lib/__tests__/reportRange.test.ts) | Reports consultation | unit | available | 6 |
| [react/src/lib/__tests__/reportsModel.test.ts](../react/src/lib/__tests__/reportsModel.test.ts) | Reports and Ask guidance | unit | available | 6 |
| [react/src/lib/__tests__/routeMotion.test.ts](../react/src/lib/__tests__/routeMotion.test.ts) | Page transitions | unit | available | 3 |
| [react/src/lib/__tests__/rrule.test.ts](../react/src/lib/__tests__/rrule.test.ts) | Recurring and budgets | unit | available | 11 |
| [react/src/lib/__tests__/serverEngine.test.ts](../react/src/lib/__tests__/serverEngine.test.ts) | Ask Vyact on the server | unit | conditional | 4 |
| [react/src/lib/__tests__/serverNudgeParity.test.ts](../react/src/lib/__tests__/serverNudgeParity.test.ts) | Server nudges on the app rules (T5c) | contract-unit | conditional | 2 |
| [react/src/lib/__tests__/sessionWorkflow.test.ts](../react/src/lib/__tests__/sessionWorkflow.test.ts) | Session transitions | store-integration | conditional | 4 |
| [react/src/lib/__tests__/settingsHouseholdRow.test.ts](../react/src/lib/__tests__/settingsHouseholdRow.test.ts) | Frontend guards (W6) | unit | available | 2 |
| [react/src/lib/__tests__/sharedSplitsWorkflow.test.ts](../react/src/lib/__tests__/sharedSplitsWorkflow.test.ts) | Shared splits | contract-unit | conditional | 3 |
| [react/src/lib/__tests__/shortcuts.test.ts](../react/src/lib/__tests__/shortcuts.test.ts) | Frontend guards (W6) | unit | available | 4 |
| [react/src/lib/__tests__/smsFallbackHandler.test.ts](../react/src/lib/__tests__/smsFallbackHandler.test.ts) | Bank messages handler | handler-integration | conditional | 8 |
| [react/src/lib/__tests__/smsReview.test.ts](../react/src/lib/__tests__/smsReview.test.ts) | Bank messages finished on WhatsApp | contract-unit | conditional | 19 |
| [react/src/lib/__tests__/smsReviewSql.test.ts](../react/src/lib/__tests__/smsReviewSql.test.ts) | Bank messages SQL | sql-integration | conditional | 17 |
| [react/src/lib/__tests__/splitEdit.test.ts](../react/src/lib/__tests__/splitEdit.test.ts) | Split editing | store-integration | available | 4 |
| [react/src/lib/__tests__/splitEmailGuardSql.test.ts](../react/src/lib/__tests__/splitEmailGuardSql.test.ts) | Split email guard SQL | sql-integration | conditional | 4 |
| [react/src/lib/__tests__/splitEmailHandler.test.ts](../react/src/lib/__tests__/splitEmailHandler.test.ts) | Split email handler | handler-integration | conditional | 5 |
| [react/src/lib/__tests__/splitEmailResult.test.ts](../react/src/lib/__tests__/splitEmailResult.test.ts) | Split sharing rules | unit | available | 2 |
| [react/src/lib/__tests__/splitParticipants.test.ts](../react/src/lib/__tests__/splitParticipants.test.ts) | Split sharing rules | unit | available | 4 |
| [react/src/lib/__tests__/splitShareQueue.test.ts](../react/src/lib/__tests__/splitShareQueue.test.ts) | Split sharing through the sync queue (F1c) | store-integration | conditional | 9 |
| [react/src/lib/__tests__/storage.test.ts](../react/src/lib/__tests__/storage.test.ts) | Storage and synchronization | storage-integration | available | 6 |
| [react/src/lib/__tests__/supabaseAdapter.test.ts](../react/src/lib/__tests__/supabaseAdapter.test.ts) | Cloud adapter contracts | contract-unit | conditional | 14 |
| [react/src/lib/__tests__/sync.test.ts](../react/src/lib/__tests__/sync.test.ts) | Storage and synchronization | storage-integration | available | 6 |
| [react/src/lib/__tests__/syncDevice.test.ts](../react/src/lib/__tests__/syncDevice.test.ts) | Sync on the device (F1a) | store-integration | conditional | 12 |
| [react/src/lib/__tests__/syncMerge.test.ts](../react/src/lib/__tests__/syncMerge.test.ts) | Sync row merge and delta pull (F1b) | store-integration | conditional | 11 |
| [react/src/lib/__tests__/syncRevisions.test.ts](../react/src/lib/__tests__/syncRevisions.test.ts) | Sync revisions and rollback | store-integration | conditional | 8 |
| [react/src/lib/__tests__/timeZoneDay.test.ts](../react/src/lib/__tests__/timeZoneDay.test.ts) | Time zone (local today) | unit | available | 4 |
| [react/src/lib/__tests__/toastPolicy.test.ts](../react/src/lib/__tests__/toastPolicy.test.ts) | Frontend guards (W6) | unit | available | 2 |
| [react/src/lib/__tests__/trackEBaseline.test.ts](../react/src/lib/__tests__/trackEBaseline.test.ts) | Track E spending baseline | unit | available | 7 |
| [react/src/lib/__tests__/trackEBudgets.test.ts](../react/src/lib/__tests__/trackEBudgets.test.ts) | Track E budget progress | unit | available | 9 |
| [react/src/lib/__tests__/trackEEmiRetireSql.test.ts](../react/src/lib/__tests__/trackEEmiRetireSql.test.ts) | Track E EMI schedules retired SQL | sql-integration | conditional | 3 |
| [react/src/lib/__tests__/trackELoanEmis.test.ts](../react/src/lib/__tests__/trackELoanEmis.test.ts) | Track E loan EMIs in Recurring | unit | available | 7 |
| [react/src/lib/__tests__/trackEOrphanLoanSql.test.ts](../react/src/lib/__tests__/trackEOrphanLoanSql.test.ts) | Track E orphan loan accounts SQL | sql-integration | conditional | 3 |
| [react/src/lib/__tests__/trackESpending.test.ts](../react/src/lib/__tests__/trackESpending.test.ts) | Track E spending | unit | available | 10 |
| [react/src/lib/__tests__/transactionsCsv.test.ts](../react/src/lib/__tests__/transactionsCsv.test.ts) | Transactions CSV export | unit | available | 3 |
| [react/src/lib/__tests__/uxa153Numbers.test.ts](../react/src/lib/__tests__/uxa153Numbers.test.ts) | Formatting and structured content | unit | available | 14 |
| [react/src/lib/__tests__/uxa1541Polish.test.ts](../react/src/lib/__tests__/uxa1541Polish.test.ts) | Formatting and structured content | unit | available | 7 |
| [react/src/lib/__tests__/uxa154Pip.test.ts](../react/src/lib/__tests__/uxa154Pip.test.ts) | Formatting and structured content | unit | available | 9 |
| [react/src/lib/__tests__/uxAudit147.test.ts](../react/src/lib/__tests__/uxAudit147.test.ts) | Pip confirmed actions | unit | conditional | 9 |
| [react/src/lib/__tests__/uxAudit148.test.ts](../react/src/lib/__tests__/uxAudit148.test.ts) | Pip confirmed actions | unit | conditional | 42 |
| [react/src/lib/__tests__/uxAudit1481.test.ts](../react/src/lib/__tests__/uxAudit1481.test.ts) | Pip confirmed actions | unit | conditional | 7 |
| [react/src/lib/__tests__/uxAudit149.test.ts](../react/src/lib/__tests__/uxAudit149.test.ts) | Pip confirmed actions | unit | conditional | 22 |
| [react/src/lib/__tests__/uxAudit150.test.tsx](../react/src/lib/__tests__/uxAudit150.test.tsx) | v10.150 open items (Pip card edits, debt milestone, range name, loan wording) | contract-unit | available | 10 |
| [react/src/lib/__tests__/v91.test.ts](../react/src/lib/__tests__/v91.test.ts) | Recurring and budgets | unit | available | 5 |
| [react/src/lib/__tests__/vyactMark.test.tsx](../react/src/lib/__tests__/vyactMark.test.tsx) | The Vyact mark and its motion | contract-unit | available | 12 |
| [react/src/lib/__tests__/w7aAppFixes.test.ts](../react/src/lib/__tests__/w7aAppFixes.test.ts) | Small app fixes (W7a) | unit | available | 13 |
| [react/src/lib/__tests__/w7bPublicBuild.test.ts](../react/src/lib/__tests__/w7bPublicBuild.test.ts) | Public site and build config (W7b) | contract-unit | available | 7 |
| [react/src/lib/__tests__/w8aAppFixes.test.ts](../react/src/lib/__tests__/w8aAppFixes.test.ts) | App fixes (W8a) | unit | available | 12 |
| [react/src/lib/__tests__/w8bEdgeFixes.test.ts](../react/src/lib/__tests__/w8bEdgeFixes.test.ts) | Edge robustness (W8b) | contract-unit | available | 5 |
| [react/src/lib/__tests__/w8dSiteFixes.test.ts](../react/src/lib/__tests__/w8dSiteFixes.test.ts) | Site, platform and docs (W8d) | contract-unit | available | 11 |
| [react/src/lib/__tests__/webPush.test.ts](../react/src/lib/__tests__/webPush.test.ts) | Web Push | contract-unit | conditional | 15 |
| [react/src/lib/__tests__/webPushDevice.test.ts](../react/src/lib/__tests__/webPushDevice.test.ts) | Web Push | contract-unit | conditional | 9 |
| [react/src/lib/__tests__/whatsappConversation.test.ts](../react/src/lib/__tests__/whatsappConversation.test.ts) | WhatsApp dispatch | contract-unit | conditional | 3 |
| [react/src/lib/__tests__/whatsappCorrectToLoanSql.test.ts](../react/src/lib/__tests__/whatsappCorrectToLoanSql.test.ts) | WhatsApp EMI correction SQL | sql-integration | conditional | 6 |
| [react/src/lib/__tests__/whatsappDispatch.test.ts](../react/src/lib/__tests__/whatsappDispatch.test.ts) | WhatsApp dispatch | contract-unit | conditional | 17 |
| [react/src/lib/__tests__/whatsappFollowups.test.ts](../react/src/lib/__tests__/whatsappFollowups.test.ts) | WhatsApp dispatch | contract-unit | conditional | 8 |
| [react/src/lib/__tests__/whatsappParser.test.ts](../react/src/lib/__tests__/whatsappParser.test.ts) | WhatsApp parser | unit | conditional | 34 |
| [react/src/lib/__tests__/whatsappTemplates.test.ts](../react/src/lib/__tests__/whatsappTemplates.test.ts) | WhatsApp templates | contract-unit | conditional | 22 |
| [react/src/lib/__tests__/whatsappTemplateSenders.test.ts](../react/src/lib/__tests__/whatsappTemplateSenders.test.ts) | WhatsApp dispatch | contract-unit | conditional | 16 |
| [react/src/lib/__tests__/whatsappTemplateValidation.test.ts](../react/src/lib/__tests__/whatsappTemplateValidation.test.ts) | WhatsApp dispatch | contract-unit | conditional | 5 |
| [react/src/lib/__tests__/whatsappWorkflow.test.ts](../react/src/lib/__tests__/whatsappWorkflow.test.ts) | WhatsApp handlers | handler-integration | conditional | 73 |

## 4. Roster

The Vitest roster is the generated JSON above. The following historical browser IDs remain reconciled separately; presence does not mean the browser/cloud lane passed.

| ID | File | Scenario |
|---|---|---|
| CON-E2E-001 | `react/e2e/tests/smoke.spec.ts` | boots into the dashboard in local-only mode | App-shell smoke. |
| CON-E2E-002 | `react/e2e/tests/smoke.spec.ts` | does not render a cloud auth screen | Confirms local-only env. |
| CON-E2E-003 | `react/e2e/tests/smoke.spec.ts` | seeded transactions are visible on the Transactions page | Seed fixture wiring. |
| CON-E2E-004 | `react/e2e/tests/smoke.spec.ts` | seeded data survives a full page reload (persistence guard) | Regression guard for the v6.4 cache-no-clobber fix. |
| CON-E2E-005 | `react/e2e/tests/error-boundary.spec.ts` | shows fallback UI when a child throws | Regression guard for **TD-05** (PR #4). Navigates to `/__e2e_error` (a page that throws on render) and asserts the boundary's fallback + reset. |
| CON-E2E-006 | `react/e2e/tests/code-splitting.spec.ts` | Recharts lazy-loads only when chart pages are visited | Regression guard for **TD-11** (PR #5). Asserts Recharts is NOT requested on `/transactions` but IS requested after navigating to `/dashboard`. |
| CON-E2E-007 | `react/e2e/tests/transactions-create.spec.ts` | [TXN-FC-001] creates an income transaction with the minimum required fields | Functional-case spec landed via the QA scaffolding stream. Originally tagged `TXN-FC-001`; renamed during PR #13 review to follow the established `CON-E2E-NNN` convention while preserving the FC reference for the QA team. |
| CON-E2E-008 | `react/e2e/tests/debts-payment.spec.ts` | [DEBT-FC-002] payment splits interest and principal at the configured APR | Functional-case spec; renamed during PR #13 review. End-to-end check of the same math that `CON-UNIT-030/048` pin at the unit level. |
| CON-E2E-009 | `react/e2e/tests/networth-impact.spec.ts` | [NWRT-FC-002] income to a linked account moves NetWorth total assets | Functional-case spec; renamed during PR #13 review. Cross-module assertion (Transactions → NetWorth). |
| CON-E2E-024 | `react/e2e/tests/permissions-local.spec.ts` | [PERM-FC-001] in local-only mode the Budgets page renders the "+ Add Budget" affordance, shows no "View only" marker, and `__ff_store` reports `myRole === 'owner'` | **Suite-integrity pin.** Lane A runs local-only; before Phase 0 `myRole` was `undefined` there, so every write-gated control was unrendered and no e2e test could reach a write journey. A failure here means the suite has silently stopped testing writes — not that one screen broke. |
| CON-E2E-025 | `react/e2e/tests/permissions-local.spec.ts` | [PERM-FC-002] clicking "+ Add Budget" opens the budget form (a routed page since v10.28.0) | **Reachability pin.** A visible button is not a reachable editor. This is the step CON-E2E-017..023 could never perform, which is why four of the eight v10.20 defect reports sat behind a green suite. |
| CON-E2E-026 | `react/e2e/lane-b/constraints.spec.ts` | [CLOUD-FC-001] inserting two allocations for the SAME category into one budget is rejected with `23505` by `uq_balloc_cat`, and exactly one row survives | **Lane B · the reason it exists.** Lane A runs localStorage-only, where there is no database and nothing to violate — calling `saveBudgetWithAllocations` with a duplicate category there resolves and stores both rows. This is the payload the budget editor produces today (defects 1 and 3), and only a real Postgres can reject it. |
| CON-E2E-027 | `react/e2e/lane-b/constraints.spec.ts` | [CLOUD-FC-002] the same category in a DIFFERENT budget period is accepted | **Over-correction guard.** The constraint is scoped to `(budget_id, category)`. A fix for the duplicate bug that de-duplicated on category alone would silently stop a category being budgeted next month. |
| CON-E2E-028 | `react/e2e/lane-b/rls-isolation.spec.ts` | [CLOUD-FC-003] Alice cannot read Bob's household, memberships or transactions; Bob can read his own | **The negative isolation test** `e2e/README.md` calls "most importantly". Asserted through clients authenticated as real users, never the service role — which bypasses RLS and would pass against a database with no policies at all. The positive control (Bob sees his own row) stops it passing against an empty database. |
| CON-E2E-029 | `react/e2e/lane-b/rls-isolation.spec.ts` | [CLOUD-FC-004] Alice's UPDATE and DELETE against Bob's transaction affect **zero rows**, and the row survives unchanged | **Cause-A pin.** A blocked write returns success with no error — verified directly against the schema (`row_count = 0`, no exception). That silent-no-op is the mechanism behind defects 5 and 7, so the assertion is on rows affected, never on the absence of an error. |
| CON-E2E-030 | `react/e2e/lane-b/rls-isolation.spec.ts` | [CLOUD-FC-005] Alice cannot INSERT a row addressed at Bob's household (`42501`) | **Write-side isolation.** Reads and writes are governed by separate policies; covering only reads would leave cross-household injection untested. |
| CON-E2E-031 | `react/e2e/lane-b/account-patch.spec.ts` | [CLOUD-FC-006] the audit's acceptance test verbatim — reconcile an account, rename it through the real `SupabaseAdapter`, reload from cloud, and assert balance, offset and history are unchanged | **Audit F1 · end-to-end proof.** CON-UNIT-081 pins the payload; this proves the row that actually lands in Postgres. Drives the production adapter under the actor's own RLS, so it exercises the browser's exact code path. Lane A could never show this — it has no database to lose data in. |
| CON-E2E-032 | `react/e2e/lane-b/account-patch.spec.ts` | [CLOUD-FC-007] archiving an account is likewise metadata-only and preserves its opening balance | **Same path, different field.** An archived account still carries history; zeroing it would corrupt net worth silently the moment it were unarchived. |
| CON-E2E-033 | `react/e2e/lane-b/write-not-applied.spec.ts` | [CLOUD-FC-008] a soft-delete the caller is not permitted to make rejects with `WriteNotAppliedError`, and the row is verifiably untouched from its owner's side | **Proves the premise, not just the mock.** CON-UNIT-084 asserts the adapter's row-count check with a stub; this proves a REAL policy really does refuse silently. If Postgres ever started raising instead, the mocks would keep passing and only this file would notice. |
| CON-E2E-034 | `react/e2e/lane-b/write-not-applied.spec.ts` | [CLOUD-FC-009] deleting another user's household rejects, and the household survives | **Defect 5's mechanism, closed.** Verified from the owner's side, because an empty read for the attacker would prove nothing. |
| CON-E2E-035 | `react/e2e/lane-b/write-not-applied.spec.ts` | [CLOUD-FC-010] the owner's own delete still tombstones normally | **The legitimate path must keep working** — a guard that rejects everything is not a fix. |
| CON-E2E-036 | `react/e2e/tests/recurring-lifecycle.spec.ts` | a schedule created for the Xth with a chosen account falls due THIS month, once | Covers the create path end to end, including the account picker that did not exist before v10.20.6, and asserts a single list row (the duplication guard). |
| CON-E2E-037 | `react/e2e/tests/recurring-lifecycle.spec.ts` | a day already past this month rolls forward, never backwards | The UI-level guard for CON-UNIT-094: a schedule must never be born overdue, because the engine acts on that date. |
| CON-E2E-038 | `react/e2e/tests/recurring-lifecycle.spec.ts` | deleting a schedule removes it and it stays deleted across a reload | **The original complaint** — "toast says deleted, refresh brings it back". The v7.3 backfill recreated any schedule whose signature had no match, with no concept of a deliberate deletion. |
| CON-E2E-039 | `react/e2e/tests/recurring-lifecycle.spec.ts` | creating a schedule writes no transaction | **The reported defect, at the UI level.** `upsertRecurring` seeded a transaction dated `startDate` (today) on every create, so setting up rent for the 28th charged you on the 8th. A schedule is a template; only the engine may materialise one. |
| CON-E2E-010 | `react/e2e/tests/transactions-create.spec.ts` | [TXN-FC-002] creates an expense with all optional fields and persists | Pre-existing Lane A scenario carried into the catalogue during the 2026-09-09 reconciliation. The suite itself is stale against Aurora (tracked in issue #74); cataloguing the ID separates "not written down" from "not passing". |
| CON-E2E-011 | `react/e2e/tests/smoke.spec.ts` | legal pages render without auth and keep the shell linkable | Pre-existing Lane A scenario carried into the catalogue during the 2026-09-09 reconciliation. The suite itself is stale against Aurora (tracked in issue #74); cataloguing the ID separates "not written down" from "not passing". |
| CON-E2E-012 | `react/e2e/tests/transactions-create.spec.ts` | [TXN-FC-004] investment records its type and account | Pre-existing Lane A scenario carried into the catalogue during the 2026-09-09 reconciliation. The suite itself is stale against Aurora (tracked in issue #74); cataloguing the ID separates "not written down" from "not passing". |
| CON-E2E-013 | `react/e2e/tests/transactions-create.spec.ts` | [TXN-FC-005] form rejects negative, zero, and non-numeric amounts | Pre-existing Lane A scenario carried into the catalogue during the 2026-09-09 reconciliation. The suite itself is stale against Aurora (tracked in issue #74); cataloguing the ID separates "not written down" from "not passing". |
| CON-E2E-014 | `react/e2e/tests/transactions-create.spec.ts` | [TXN-FC-007] preserves unicode and emoji in the description | Pre-existing Lane A scenario carried into the catalogue during the 2026-09-09 reconciliation. The suite itself is stale against Aurora (tracked in issue #74); cataloguing the ID separates "not written down" from "not passing". |
| CON-E2E-016 | `react/e2e/tests/transactions-create.spec.ts` | [TXN-FC-009] a rapid double-submit creates only one transaction | Pre-existing Lane A scenario carried into the catalogue during the 2026-09-09 reconciliation. The suite itself is stale against Aurora (tracked in issue #74); cataloguing the ID separates "not written down" from "not passing". |
| CON-E2E-017 | `react/e2e/tests/budgets.spec.ts` | [BDGT-FC-001] creates a period budget with a category allocation, starting at 0% used | Rewritten 2026-09-09 for the v9.1 container model (a budget is a period container; its limit splits into `budget_allocations` child rows). Passing. |
| CON-E2E-018 | `react/e2e/tests/budgets.spec.ts` | [BDGT-FC-002] spend in a category reduces the remaining budget | Rewritten 2026-09-09 for the v9.1 container model (a budget is a period container; its limit splits into `budget_allocations` child rows). Passing. |
| CON-E2E-019 | `react/e2e/tests/budgets.spec.ts` | [BDGT-FC-003] crossing the threshold fires a budget_threshold notification | **`test.fixme`** — the `budget_threshold` notification TYPE exists but nothing emits it on threshold crossing in local-only mode. Kept as a documented gap rather than a test asserting a notification the app never sends. |
| CON-E2E-022 | `react/e2e/tests/budgets.spec.ts` | [BDGT-FC-006] raising the limit recomputes utilisation from over to under | Rewritten 2026-09-09 for the v9.1 container model (a budget is a period container; its limit splits into `budget_allocations` child rows). Passing. |
| CON-E2E-023 | `react/e2e/tests/budgets.spec.ts` | [BDGT-FC-007] an over-budget category shows over-budget styling | Rewritten 2026-09-09 for the v9.1 container model (a budget is a period container; its limit splits into `budget_allocations` child rows). Passing. |
| CON-E2E-040 | `react/e2e/tests/smoke.spec.ts` | tolerates corrupt localStorage payloads and falls back to clean defaults | Renumbered 2026-09-09: this test had been sharing CON-E2E-008 with `debts-payment.spec.ts`, so the catalogue could not say which scenario a result belonged to. |
| CON-E2E-041 | `react/e2e/tests/smoke.spec.ts` | primary routed pages mount without page errors | Renumbered from a collision with CON-E2E-007 (`transactions-create.spec.ts`). |
| CON-E2E-042 | `react/e2e/tests/smoke.spec.ts` | boots from legacy ff_* keys and writes back under vt_* | Renumbered from a collision with CON-E2E-010 (`transactions-create.spec.ts`). |
| CON-E2E-050 | `react/e2e/tests/budget-editor.spec.ts` | every expense category is listed, with no "add category" step | Catalogued during the 2026-09-09 reconciliation pass. |
| CON-E2E-051 | `react/e2e/tests/budget-editor.spec.ts` | a store refresh mid-edit does not wipe what you typed | Catalogued during the 2026-09-09 reconciliation pass. |
| CON-E2E-052 | `react/e2e/tests/budget-editor.spec.ts` | one row per category, so a duplicate allocation is unrepresentable | Catalogued during the 2026-09-09 reconciliation pass. |
| CON-E2E-053 | `react/e2e/tests/budgets.spec.ts` | an annual budget is accepted alongside monthly | Replaces the retired CON-E2E-020/021. `month` and `annual` are the only two scopes left, so annual is what "non-monthly" now means. |
| CON-E2E-043 | `react/e2e/tests/dialog-correction.spec.ts` | Budget form page title bounds, and focus back on its opener after closing, at desktop and mobile sizes | Playwright browser workflow. v10.28.0: the form became a routed page, so "restores focus" is now proven across a history back, not a dialog close. |
| CON-E2E-054 | `react/e2e/tests/smoke.spec.ts` | the landing page itself renders at "/" in local-only mode with a single dashboard CTA | Added v10.33.0: "/" now renders the public Landing page instead of redirecting to /dashboard; CON-E2E-001/ONB-FC-004 were updated to reach the dashboard via `dashboard.goto()` (→ /dashboard directly) instead. |
| CON-E2E-055 | `react/e2e/tests/transactions-create.spec.ts` | a transfer or investment has no category field | Added v10.34.0, relocated from a removed Ask Vyact "Open form" shortcut (`finance-guidance.spec.ts` FIN-FC-002) — opens via the real Add Transaction entry point instead, since the shortcut button was removed. |

## 5. Retired IDs

Reserved permanently. Never reuse a retired ID for a new scenario.

CON-UNIT-087, CON-UNIT-088, CON-UNIT-089, CON-UNIT-090, CON-UNIT-091, CON-UNIT-097, CON-UNIT-098: removed recurring backfill/re-key tests. Both writers were DELETED from `react/src/lib/recurring.ts` in v10.22.1, not merely unwired — an exported resurrection writer with no tests and no callers is worse than either keeping it tested or removing it. Deletion is final.

Browser IDs (carried forward from the previous document; the generator never mints these):

- CON-E2E-020 — [BDGT-FC-004] quarterly budget period. The `quarterly` scope was removed from the product by `budget_scope_drop_custom`; a test for a deleted feature is not a coverage gap. Replaced by the annual-scope case in the budgets spec.
- CON-E2E-021 — [BDGT-FC-005] custom start/end budget period. The `custom` scope was removed by the same migration. Replaced by the annual-scope case in the budgets spec.
- TXN-FC-003 — transfer track creating PAIRED transfer rows. Asserted two rows per transfer, a sorted [expense, income] pair, category === transfer on both, and a __tg: note tag. All four are money-model VIOLATIONS since v9: a transfer is ONE spend/income-neutral row with both account FKs set and no category, and the __tg paired-row encoding was retired. Its failure was the correct behaviour; passing would have broken INV-1.
- TXN-FC-010 — track picker narrowing investment categories. The track picker was retired in v9 (D3).
- TXN-FC-011 — edit mode opening with the track locked and no picker. Same retired control.
- TXN-FC-012 — numeric shortcuts choosing each track. Same retired control; the surviving half (Escape closes the modal) is covered by A11Y-FC-001.
- CON-E2E-015 — [TXN-FC-008] storing the original currency of a transaction. The form has no currency picker: an account's currency is the household's (v10.23.0) and a foreign amount is converted at entry, so there is no per-entry currency to store. Retired 2026-09-29 (v10.49.1, #45).
- TXN-FC-013 — text time entry rejecting malformed input. Time is set with the TimeDial behind "Pick a time"; there is no text entry and the dial cannot produce a malformed time. Its replacement is TXN-FC-014 (the time control opens the dial). Retired 2026-09-29 (v10.49.1, #45).
- ONB-FC-002 — "Skip" applying the Family template's starter data. The template wizard was replaced by Pip's two-minute setup (household-owned onboarding, v10.13+); its rules are covered by the onboarding unit suites. Retired 2026-09-29 (v10.49.1, #45).
- ONB-FC-003 — the chosen primary concern persisting in onboarding metadata. Same retired wizard. Retired 2026-09-29 (v10.49.1, #45).
- ONB-FC-005 — completing the wizard setting onboardedAt and flipping the Settings relaunch label. Same retired wizard. Retired 2026-09-29 (v10.49.1, #45).

## 6. Deployment Verification

See [UNIT_TEST_CI_HANDOFF.md](UNIT_TEST_CI_HANDOFF.md) for the ten happy-path groups, mocked boundaries, commands and remaining live-environment gates.
