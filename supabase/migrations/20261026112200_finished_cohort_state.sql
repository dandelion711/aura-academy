-- Keep enum expansion in its own transaction before guards or projections use it.
alter type public.cohort_status add value if not exists 'finished' before 'archived';
