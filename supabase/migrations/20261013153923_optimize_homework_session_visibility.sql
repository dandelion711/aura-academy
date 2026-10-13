-- course_lesson_visible() checks the authoritative session assignment for each
-- candidate homework/lesson row. The (kind, id) primary key cannot look up the
-- projected UUID: without this expression index every check hashes all sessions.
-- Keep the existing RLS functions, policies, and grants unchanged.
create index course_platform_session_lesson_idx
  on private.course_platform_records (private.course_platform_uuid(id))
  where kind = 'sessions';
