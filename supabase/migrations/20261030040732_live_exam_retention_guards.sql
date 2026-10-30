alter table private.live_exams add constraint live_exam_payload_valid check ((
 jsonb_typeof(payload->'title')='string' and length(payload->>'title') between 1 and 120
 and payload->>'fps' in ('20','30') and payload->>'resolution' in ('720p','1080p')
 and payload->>'format' in ('paper','computer') and payload->>'minutes' in ('60','75','90')
 and payload->>'status' in ('scheduled','open','ended','cancelled')
 and jsonb_array_length(payload->'students') between 1 and 10
) is true);
create or replace function public.live_exam_cleanup(p_ack uuid default null) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if p_ack is not null then update private.live_exams set cleanup_pending=false where id=p_ack; end if;
 update private.live_exams set payload=payload||jsonb_build_object('status','ended','endedAt',ends_at),cleanup_pending=true where payload->>'status'='open' and ends_at<=now();
 delete from private.live_exams where expires_at<now();
 return coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'closing',e.cleanup_pending,'issued',coalesce((select jsonb_agg(actor) from private.live_exam_grants where exam_id=e.id),'[]'), 'allowed',coalesce((select jsonb_agg(p.id) from public.profiles p where p.status='active' and (p.role='admin' or (p.role='teacher' and exists(select 1 from public.class_teachers t where t.class_id=e.class_id and t.teacher_id=p.id and t.status='active' and t.left_at is null)) or (p.role='student' and exists(select 1 from jsonb_array_elements(e.payload->'students') s where s->>'id'=p.id::text)))),'[]'))) from private.live_exams e where cleanup_pending or payload->>'status'='open'),'[]');
end $$;
