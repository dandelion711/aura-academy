insert into private.course_platform_records(kind,id,course_id,data) values
('courses','zone-shanghai','zone-shanghai','{"id":"zone-shanghai","start":"2026-10-01","end":"2026-10-31","timezone":"Asia/Shanghai"}'),
('plans','zone-tuesday','zone-shanghai','{"id":"zone-tuesday","courseId":"zone-shanghai","series":"zone-tue","from":"2026-10-01","until":null,"anchor":"2026-10-01","every":1,"days":[2],"time":"16:00","timezone":"Asia/Dubai","displayTimezone":"Asia/Shanghai"}'),
('plans','zone-friday','zone-shanghai','{"id":"zone-friday","courseId":"zone-shanghai","series":"zone-fri","from":"2026-10-01","until":null,"anchor":"2026-10-01","every":1,"days":[5],"time":"14:30","timezone":"Asia/Dubai"}'),
('sessions','zone-lesson','zone-shanghai','{"id":"zone-lesson","courseId":"zone-shanghai","series":"zone-tue","date":"2026-10-06","startsAt":"2026-10-06T12:00:00.000Z","timezone":"Asia/Dubai","exception":false,"attendance":{"student":{"status":"present"}}}'),
('events','zone-money','zone-shanghai','{"id":"zone-money","amount":1000,"date":"2026-10-06"}'),
('courses','zone-island','zone-island','{"id":"zone-island","start":"2026-09-07","end":"2026-09-27","timezone":"Pacific/Kiritimati"}'),
('plans','zone-sunday','zone-island','{"id":"zone-sunday","courseId":"zone-island","series":"zone-sun","from":"2026-09-07","until":null,"anchor":"2026-09-07","every":2,"days":[0],"time":"12:00","timezone":"UTC"}'),
('sessions','zone-boundary','zone-island','{"id":"zone-boundary","courseId":"zone-island","series":"zone-sun","date":"2026-09-27","startsAt":"2026-09-27T12:00:00.000Z","timezone":"UTC","exception":false}'),
('courses','zone-dst','zone-dst','{"id":"zone-dst","start":"2026-10-26","end":"2026-11-10","timezone":"Asia/Shanghai"}'),
('plans','zone-newyork','zone-dst','{"id":"zone-newyork","courseId":"zone-dst","series":"zone-ny","from":"2026-10-26","until":null,"anchor":"2026-10-26","every":1,"days":[1],"time":"12:00","timezone":"America/New_York"}'),
('sessions','zone-season','zone-dst','{"id":"zone-season","courseId":"zone-dst","series":"zone-ny","date":"2026-11-02","startsAt":"2026-11-02T17:00:00.000Z","timezone":"America/New_York","exception":false}');
create temp table cohort_zone_original as select * from private.course_platform_records;
create temp table cohort_zone_revision as select revision from private.course_platform_revision;
