-- Preface Fitness | run once in a dedicated Supabase project as the database owner.
create schema if not exists pf_private;
revoke all on schema pf_private from public, anon, authenticated;
create table if not exists pf_private.owners(
  email text primary key check(email=lower(email))
);
create table if not exists pf_private.workspace(
  singleton boolean primary key default true check(singleton),
  rev bigint not null default 0,
  records jsonb not null,
  updated_at timestamptz not null default now(),
  changed_by uuid
);
create table if not exists pf_private.photos(
  member_id text primary key,
  image text not null
);
alter table pf_private.owners enable row level security;
alter table pf_private.workspace enable row level security;
alter table pf_private.photos enable row level security;
revoke all on all tables in schema pf_private from public, anon, authenticated;
insert into pf_private.workspace(records) values
('{"owner":"Owner","members":[],"attendance":[],"payments":[],"staff":[],"leads":[],"expenses":[],"training":[],"pt":[],"progress":[],"diet":[],"messages":[],"feedback":[],"coaching":[],"terminalLinks":[]}'::jsonb)
on conflict do nothing;

-- The RPCs are the only client entry points. No unrestricted table privileges.
create or replace function pf_private.pf_read(known_rev bigint default -1)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if not exists(select 1 from pf_private.owners o join auth.users u on lower(u.email)=o.email
    where u.id=auth.uid() and u.email_confirmed_at is not null and u.deleted_at is null
      and (u.banned_until is null or u.banned_until < now())) then
    raise exception 'Owner required' using errcode='42501';
 end if;
 select case when rev=known_rev then jsonb_build_object('rev',rev)
 else jsonb_build_object('rev',rev,'records',records,'photos',
    coalesce((select jsonb_object_agg(member_id,image) from pf_private.photos),'{}'::jsonb)) end
 into result from pf_private.workspace where singleton;
 return result;
end $$;

create or replace function pf_private.pf_save(expected_rev bigint, next_records jsonb, photo_changes jsonb default '{}'::jsonb)
returns bigint language plpgsql security definer set search_path='' as $$
declare current_rev bigint; k text; v text;
begin
 if not exists(select 1 from pf_private.owners o join auth.users u on lower(u.email)=o.email
    where u.id=auth.uid() and u.email_confirmed_at is not null and u.deleted_at is null
      and (u.banned_until is null or u.banned_until < now())) then
    raise exception 'Owner required' using errcode='42501';
 end if;
 select rev into strict current_rev from pf_private.workspace where singleton for update;
 if expected_rev is distinct from current_rev then raise exception 'Refresh required' using errcode='40001'; end if;
 if jsonb_typeof(next_records) is distinct from 'object' or jsonb_typeof(next_records->'owner') is distinct from 'string'
    or octet_length(next_records::text)>12000000 or jsonb_typeof(photo_changes) is distinct from 'object'
    or octet_length(photo_changes::text)>25000000 then raise exception 'Invalid workspace'; end if;
 foreach k in array array['members','payments','attendance','staff','leads','expenses','training','pt','progress','diet','messages','feedback'] loop
  if jsonb_typeof(next_records->k) is distinct from 'array' then raise exception 'Missing collection'; end if;
 end loop;
 if exists(select 1 from jsonb_array_elements(next_records->'members') m
     where coalesce(m->>'id','') !~ '^[A-Za-z0-9_-]{1,100}$' or jsonb_typeof(m->'name') is distinct from 'string')
    or exists(select 1 from jsonb_array_elements(next_records->'members') m group by m->>'id' having count(*)>1)
    then raise exception 'Invalid member'; end if;
 for k,v in select * from jsonb_each_text(photo_changes) loop
  if not exists(select 1 from jsonb_array_elements(next_records->'members') m where m->>'id'=k)
     then raise exception 'Member required'; end if;
  if v is null or v='' then delete from pf_private.photos where member_id=k;
  else
   if octet_length(v)>1500000 or v !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$'
     then raise exception 'Invalid image'; end if;
   insert into pf_private.photos(member_id,image) values(k,v)
   on conflict(member_id) do update set image=excluded.image;
  end if;
 end loop;
 delete from pf_private.photos p where not exists(
    select 1 from jsonb_array_elements(next_records->'members') m where m->>'id'=p.member_id);
 update pf_private.workspace set rev=rev+1,records=next_records,changed_by=auth.uid(),updated_at=now() where singleton;
 return current_rev+1;
end $$;
create or replace function public.pf_read(known_rev bigint default -1)
returns jsonb language sql security invoker set search_path='' as $
 select pf_private.pf_read(known_rev);
$;
create or replace function public.pf_save(expected_rev bigint,next_records jsonb,photo_changes jsonb default '{}'::jsonb)
returns bigint language sql security invoker set search_path='' as $
 select pf_private.pf_save(expected_rev,next_records,photo_changes);
$;
revoke all on function pf_private.pf_read(bigint), pf_private.pf_save(bigint,jsonb,jsonb) from public,anon,authenticated;
grant usage on schema pf_private to authenticated;
grant execute on function pf_private.pf_read(bigint), pf_private.pf_save(bigint,jsonb,jsonb) to authenticated;
revoke all on function public.pf_read(bigint), public.pf_save(bigint,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.pf_read(bigint), public.pf_save(bigint,jsonb,jsonb) to authenticated;
notify pgrst,'reload schema';
