# Family Finance · Phases 6–10

## Release order

1. Confirm the project is the one used by the deployed app. Back up the database. The first migration must already be in place. Check that public.finance_plans, public.transactions and the own_plans policy exist.
2. Run [202612210002_family_planner.sql](supabase/migrations/202612210002_family_planner.sql) once in staging. It adds two flags, an asset register and a reader list. It does not edit transactions. Do not rerun the original migration.
3. Deploy this branch to a preview using staging credentials. Sign in with two test accounts. Verify the scenarios below before applying the same migration to production and deploying the UI. If the new tables cannot be read, the prior Planner remains available.
4. To roll back, restore the previous UI and retain the tables. Revoke any unwanted reader permissions before rollback. An older UI cannot manage new sharing permissions.

## Acceptance checks

- In Budgets, compare the suggestions with up to six completed months with ledger activity. Check 80%, 90% and 100% alerts on Dashboard. Use a carry-forward limit in a later month. Saving a new non-carrying limit stops subsequent inheritance. Copying last month adds only missing limits as personal records.
- Review a suggested schedule. It must not create a payment until Review & post is confirmed. An existing posting stays linked by schedule ID and month. Suggestions group by person, category, description, tracking name and direction with at least three months, one entry per active month, at most seven days of variation and amounts within 25% of their median.
- Open Properties and register one unit per name. For historical rent, edit the existing transaction and tag it with Property and the exact unit name. Use the Rent income category. Do not re-enter existing payments. Due days clamp to month end. The first and last lease months use the full rent.
- Register investments and debts at their latest values. Update valuations manually. Cash flow uses the selected month, while net worth uses current recorded balances. Enter a property only once. Do not enter a refundable deposit a second time as a liability.
- For a sharing test, grant read access using the other test account's ID from Family. Share only a test record. Verify Personal records remain hidden and the reader cannot edit the shared record. Revoke access and refresh the reader's session. Sharing covers all current and future Family records, including lease and tenant details, and does not change existing ledger permissions.
- In Reports, toggle shared holdings, check for joint holdings entered twice, and print to PDF. Printouts contain financial information. The ledger totals include only transactions available under existing permissions. Shared plans and assets do not grant access to another ledger.
