select plan(5);
select is((select target->>'lesson_starts_at' from public.notifications where event_key='timezone-upgrade')::timestamptz,'2026-10-05T20:30:00Z'::timestamptz,'Existing homework messages retain the lesson instant across midnight');
select is((select body from public.notifications where event_key='timezone-upgrade'),'Speaking','Existing push messages no longer include a fixed Dubai date');
select is((select target->>'lesson_subject' from public.notifications where event_key='timezone-upgrade'),'Speaking','Client can compose a local lesson date with the subject');
select ok((select (to_jsonb(n)-'body'-'target')=(to_jsonb(o)-'body'-'target') from public.notifications n join timezone_original_notifications o using(id)),'Backfill preserves notification identities, timestamps and read/resolved state');
select ok((select (n.target-'lesson_starts_at'-'lesson_subject')=o.target from public.notifications n join timezone_original_notifications o using(id)),'Backfill preserves existing navigation targets');
