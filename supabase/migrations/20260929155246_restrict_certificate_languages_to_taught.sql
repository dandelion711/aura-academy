-- Aura Academy's course-language registry. ISO 639-3 remains the code authority;
-- this smaller list controls which languages may be used on new certificates.
create table private.certificate_taught_languages (
 code text primary key references private.certificate_languages(code),
 added_at timestamptz not null default now()
);
alter table private.certificate_taught_languages enable row level security;
revoke all on private.certificate_taught_languages from public,anon,authenticated;
comment on table private.certificate_taught_languages is
 'Academy-approved course languages for new certificates; add a code only when the language is offered or taught.';
insert into private.certificate_taught_languages(code) values ('ENG'),('ZHO');

create or replace function private.search_certificate_languages(p_query text)
returns table(code text,name text) language plpgsql stable security definer set search_path='' as $$
declare term text:=lower(trim(p_query));
begin
 if private.certificate_role() not in ('teacher','admin') then raise exception 'Staff access required'; end if;
 if term is null or length(term)<2 or length(term)>80 then return; end if;
 return query
 select l.code,l.name from private.certificate_taught_languages t
 join private.certificate_languages l on l.code=t.code
 where position(term in lower(l.name))>0 or position(term in lower(l.code))>0
 order by case when lower(l.name)=term then 0 when lower(l.code)=term then 1
  when lower(l.name) like term||'%' then 2 when lower(l.code) like term||'%' then 3 else 4 end,l.name,l.code
 limit 10;
end $$;

create function private.list_certificate_taught_languages()
returns table(code text,name text) language plpgsql stable security definer set search_path='' as $$
begin
 if private.certificate_role() not in ('teacher','admin') then raise exception 'Staff access required'; end if;
 return query select l.code,l.name from private.certificate_taught_languages t
 join private.certificate_languages l on l.code=t.code order by l.name,l.code;
end $$;
revoke all on function private.list_certificate_taught_languages() from public,anon;
grant execute on function private.list_certificate_taught_languages() to authenticated;
create function public.list_certificate_taught_languages()
returns table(code text,name text) language sql stable security invoker set search_path='' as $$
 select * from private.list_certificate_taught_languages()
$$;
revoke all on function public.list_certificate_taught_languages() from public,anon;
grant execute on function public.list_certificate_taught_languages() to authenticated;

-- Administrators can search the ISO source when adding a newly offered language.
create function private.search_official_certificate_languages(p_query text)
returns table(code text,name text) language plpgsql stable security definer set search_path='' as $$
declare term text:=lower(trim(p_query));
begin
 if private.certificate_role()<>'admin' then raise exception 'Administrator access required'; end if;
 if term is null or length(term)<2 or length(term)>80 then return; end if;
 return query
 select l.code,l.name from private.certificate_languages l
 where position(term in lower(l.name))>0 or position(term in lower(l.code))>0
 order by case when lower(l.name)=term then 0 when lower(l.code)=term then 1
  when lower(l.name) like term||'%' then 2 when lower(l.code) like term||'%' then 3 else 4 end,l.name,l.code
 limit 10;
end $$;
revoke all on function private.search_official_certificate_languages(text) from public,anon;
grant execute on function private.search_official_certificate_languages(text) to authenticated;
create function public.search_official_certificate_languages(p_query text)
returns table(code text,name text) language sql stable security invoker set search_path='' as $$
 select * from private.search_official_certificate_languages(p_query)
$$;
revoke all on function public.search_official_certificate_languages(text) from public,anon;
grant execute on function public.search_official_certificate_languages(text) to authenticated;

create function private.set_certificate_taught_language(p_code text,p_enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
declare normalized text:=upper(trim(p_code));
begin
 if private.certificate_role()<>'admin' then raise exception 'Administrator access required'; end if;
 if p_enabled is null then raise exception 'Choose whether the language is offered'; end if;
 if not exists(select 1 from private.certificate_languages l where l.code=normalized) then
  raise exception 'Choose an official ISO 639 Set 3 language code';
 end if;
 if p_enabled then
  insert into private.certificate_taught_languages(code) values(normalized) on conflict do nothing;
 else
  delete from private.certificate_taught_languages where code=normalized;
 end if;
end $$;
revoke all on function private.set_certificate_taught_language(text,boolean) from public,anon;
grant execute on function private.set_certificate_taught_language(text,boolean) to authenticated;
create function public.set_certificate_taught_language(p_code text,p_enabled boolean)
returns void language sql security invoker set search_path='' as $$
 select private.set_certificate_taught_language(p_code,p_enabled)
$$;
revoke all on function public.set_certificate_taught_language(text,boolean) from public,anon;
grant execute on function public.set_certificate_taught_language(text,boolean) to authenticated;

-- Trigger ordering puts this check after prepare_certificate, so it validates the
-- final generated document without changing how existing certificates are read.
create function private.validate_certificate_taught_language()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from private.certificate_taught_languages t where t.code=new.language_code) then
  raise exception 'Choose a language currently offered by the academy';
 end if;
 return new;
end $$;
revoke all on function private.validate_certificate_taught_language() from public,anon,authenticated;
create trigger zz_validate_certificate_taught_language before insert on public.certificates
for each row execute function private.validate_certificate_taught_language();
