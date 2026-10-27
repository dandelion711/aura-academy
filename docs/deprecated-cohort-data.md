# Recovering deprecated cohort data

Deprecated cohort data is private cold storage. The website does not fetch, browse, export or restore it. Recovery requires a privileged backend/database connection and an active administrator identity. Do not put service credentials in the frontend.

A batch preserves the cohort source context immediately before the finish save and the original SQL rows that left active storage. FK-dependent rows such as homework, lesson-teacher links and calendar versions are captured automatically. Its lifecycle is `deprecated` until successfully restored; original private copies remain afterward.

## Locate and export

From a privileged backend connection, inspect metadata without loading it through a portal:

```sql
select id, state, course_ids, legacy_class_id, created_at
from private.deprecated_cohort_batches
order by created_at desc;
```

Replace ADMIN_UUID and BATCH_UUID with the intended active administrator and batch identifiers:

```sql
select public.export_deprecated_cohort_data('ADMIN_UUID', 'BATCH_UUID');
```

Export includes the preserved engine context, relational rows and recovery metadata. It remains available when the live cohort has changed and automatic recovery is no longer safe. These functions are executable by the service role, not anonymous or authenticated frontend roles.

## Restore unchanged data

Inspect the batch first. Recovery restores the entire captured cohort context for that save, including its prior cohort lifecycle, and may restore tuition/payroll forecasts. It leaves financial events/receipts intact. A batch containing multiple cohorts is restored atomically.

```sql
select public.restore_deprecated_cohort_data(
  'ADMIN_UUID',
  'BATCH_UUID',
  (select revision from private.course_platform_revision where singleton),
  'Reason for recovering these records'
);
```

The operation locks the current revision, verifies active admin access and the expected revision, and refuses if the cohort source data changed, the financial closure changed or an active SQL row would collide with a preserved record. No later work is overwritten. Automatically seeded child placeholders are populated with their captured values during recovery. A successful recovery increments the revision, writes an audit entry and marks the batch restored. A duplicate recovery is rejected.

If automatic recovery is refused, export the preserved data for an explicit manual reconciliation. Do not bypass the conflict checks with broad database writes. There is no automatic restoration when reopening a cohort, and no recovery endpoint is exposed through the portal Edge handler.
