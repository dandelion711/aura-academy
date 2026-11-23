-- Keep enum expansion in its own transaction before functions or queries reference it.
alter type public.user_status add value if not exists 'archived';
