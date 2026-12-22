# Phase 11 · Historical mapping

## Release

1. Confirm that the first two finance migrations have been applied, take a backup and test in staging. Check that your existing transaction access policies allow intended users to select and update only the appropriate ledger rows. This change does not widen those permissions.
2. Run [202612210003_history_mapping.sql](supabase/migrations/202612210003_history_mapping.sql) once. It adds nullable classification and batch fields, an owner-only undo table, an invoker function and a trigger. It performs no backfill.
3. Deploy the branch to a preview. Before migration, History should explain the missing capability and the rest of the Planner should keep working.
4. Test with a small staging batch. Record the ledger count, amounts, categories and tags before applying. Confirm unchanged totals, an updated property receipt, correct classification in Transactions, and restoration after Undo. Verify a different account cannot read the batch. Promote the migration before deploying the frontend.
5. To roll back, undo unwanted batches newest first, then restore the previous frontend. Keep the database objects for retained mappings. Older app versions ignore classifications and may still use asset tags.

## Review workflow

Open Planner → History. It starts with all unclassified dates, independent of the month at the top. Match a property or holding by choosing a registered asset. Registering one saves a separate record and does not create a payment. A unique normalised description match can prefill the choice. Check the unit and the person before applying. Asset names written to transactions are visible to existing ledger readers even when the asset details are personal.

Use filters and select individual entries or the current page. Selections persist across filters. The bulk selector applies to all selected rows. Check the preview before saving up to 100 changes. Changing tabs, months or refreshing clears unsaved choices. No classification is saved until Apply. When moving to a non-asset class, the preview indicates that prior asset tags will be cleared.

The Reports estimate counts Expense, Property cost and unclassified outflows other than tagged investments. Card settlements, loans, investments, advances, transfers and property purchases are excluded from this estimate. It does not split loan interest from principal or independently reconcile credit card purchases. The original cash-flow and monthly budget totals continue to count all recorded outflows. Rent uses confirmed rental classifications where available and the original Rent category otherwise.

The latest 20 active batches per user are shown. Undo restores prior tags and classification only. Any inaccessible, deleted or conflicting row blocks the entire batch. Editing the transaction type, category or asset tag outside History retires its mapping. Resolve conflicting edits manually. New asset registrations are independent of undo.
