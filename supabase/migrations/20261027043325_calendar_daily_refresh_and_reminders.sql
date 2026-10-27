-- Adding a reminder changes each exported event. Advance its persistent
-- revision so existing subscribers can apply the alarm after their next fetch.
update private.lesson_calendar_versions
set revision = revision + 1, modified_at = clock_timestamp();
