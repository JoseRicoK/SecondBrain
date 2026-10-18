begin;
-- Additive: existing diary rows and analysis triggers retain their contracts.
create unique index diary_entries_identity_owner on public.diary_entries(id,user_id);
create table public.diary_stories (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null,
 title text not null check(length(btrim(title)) between 1 and 90),
 question text not null check(length(btrim(question)) between 1 and 240),
 source_entry_id uuid,
 source_date date,
 followup_date date,
 status text not null default 'active' check(status in ('active','closed')),
 lesson text not null default '' check(length(lesson)<=1000),
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp(),
 unique(user_id,request_id), unique(id,user_id),
 foreign key(source_entry_id,user_id) references public.diary_entries(id,user_id) on delete set null(source_entry_id)
);
create index diary_stories_owner_status on public.diary_stories(user_id,status,created_at desc,id desc);
create index diary_stories_source on public.diary_stories(source_entry_id,user_id);
create table public.diary_story_moments (
 id uuid primary key default gen_random_uuid(),
 story_id uuid not null,
 user_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null,
 entry_id uuid,
 date date not null,
 content text not null check(length(btrim(content)) between 1 and 5000),
 created_at timestamptz not null default clock_timestamp(),
 foreign key(story_id,user_id) references public.diary_stories(id,user_id) on delete cascade,
 foreign key(entry_id,user_id) references public.diary_entries(id,user_id) on delete set null(entry_id),
 unique(user_id,request_id)
);
create index diary_story_moments_story on public.diary_story_moments(story_id,user_id,created_at desc,id desc);
create index diary_story_moments_entry on public.diary_story_moments(entry_id,user_id);
create table public.diary_story_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 dismissed_date date
);
alter table public.diary_stories enable row level security;
alter table public.diary_story_moments enable row level security;
alter table public.diary_story_preferences enable row level security;
revoke all on public.diary_stories,public.diary_story_moments,public.diary_story_preferences from public,anon,authenticated,service_role;
-- All application reads use authenticated server routes; browser roles have no direct table access.
grant select,insert,update,delete on public.diary_stories,public.diary_story_moments,public.diary_story_preferences to service_role;
create policy diary_stories_owner_read on public.diary_stories for select to authenticated using((select auth.uid())=user_id);
create policy diary_story_moments_owner_read on public.diary_story_moments for select to authenticated using((select auth.uid())=user_id);
create policy diary_story_preferences_owner_read on public.diary_story_preferences for select to authenticated using((select auth.uid())=user_id);

create function public.create_diary_story(p_owner uuid,p_request_id uuid,p_title text,p_question text,p_followup_date date,p_source_entry_id uuid default null) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare story public.diary_stories; source public.diary_entries;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_owner::text,61018));
 select * into story from public.diary_stories where user_id=p_owner and request_id=p_request_id;
 if found then
  if story.title<>btrim(p_title) or story.question<>btrim(p_question) or story.source_entry_id is distinct from p_source_entry_id then raise exception 'request_conflict' using errcode='P0001'; end if;
  return to_jsonb(story);
 end if;
 if (select count(*) from public.diary_stories where user_id=p_owner and status='active')>=3 then raise exception 'active_limit' using errcode='P0001'; end if;
 if p_source_entry_id is not null then
  select * into source from public.diary_entries where id=p_source_entry_id and user_id=p_owner;
  if not found then raise exception 'not_found' using errcode='P0002'; end if;
 end if;
 insert into public.diary_stories(user_id,request_id,title,question,followup_date,source_entry_id,source_date)
 values(p_owner,p_request_id,btrim(p_title),btrim(p_question),p_followup_date,p_source_entry_id,source.date) returning * into story;
 return to_jsonb(story);
end; $$;

create function public.update_diary_story(p_owner uuid,p_id uuid,p_version timestamptz,p_title text,p_question text,p_followup_date date,p_status text,p_lesson text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare story public.diary_stories;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_owner::text,61018));
 select * into story from public.diary_stories where id=p_id and user_id=p_owner for update;
 if not found then raise exception 'not_found' using errcode='P0002'; end if;
 if story.updated_at is distinct from p_version then raise exception 'version_conflict' using errcode='P0001'; end if;
 if story.status='closed' and p_status='active' and (select count(*) from public.diary_stories where user_id=p_owner and status='active')>=3 then raise exception 'active_limit' using errcode='P0001'; end if;
 update public.diary_stories set title=btrim(p_title),question=btrim(p_question),followup_date=p_followup_date,status=p_status,lesson=p_lesson,updated_at=clock_timestamp() where id=p_id and user_id=p_owner returning * into story;
 return to_jsonb(story);
end; $$;

create function public.append_diary_story_moment(p_owner uuid,p_story_id uuid,p_request_id uuid,p_date date,p_content text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare story public.diary_stories; moment public.diary_story_moments; entry public.diary_entries; block text;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_owner::text,61018));
 select * into moment from public.diary_story_moments where user_id=p_owner and request_id=p_request_id;
 if found then
  if moment.story_id<>p_story_id or moment.content<>btrim(p_content) or moment.date<>p_date then raise exception 'request_conflict' using errcode='P0001'; end if;
  return jsonb_build_object('moment',to_jsonb(moment),'entryId',moment.entry_id);
 end if;
 select * into story from public.diary_stories where id=p_story_id and user_id=p_owner for update;
 if not found then raise exception 'not_found' using errcode='P0002'; end if;
 if story.status<>'active' then raise exception 'story_closed' using errcode='P0001'; end if;
 if p_date is null or p_date>(now() at time zone 'Europe/Madrid')::date or p_date<'1900-01-01'::date or p_content is null or length(btrim(p_content)) not between 1 and 5000 then raise exception 'invalid_moment' using errcode='22023'; end if;
 block:=story.title||E'\n'||btrim(p_content);
 -- ON CONFLICT locks the diary row: parallel story replies never replace prior text.
 insert into public.diary_entries(user_id,date,content,mentioned_people,updated_at)
 values(p_owner,p_date,block,'{}',clock_timestamp())
 on conflict(user_id,date) do update set content=case when btrim(public.diary_entries.content)='' then excluded.content else public.diary_entries.content||E'\n\n'||excluded.content end,updated_at=clock_timestamp()
 returning * into entry;
 if length(entry.content)>500000 then raise exception 'diary_too_long' using errcode='22023'; end if;
 insert into public.diary_story_moments(story_id,user_id,request_id,entry_id,date,content)
 values(p_story_id,p_owner,p_request_id,entry.id,p_date,btrim(p_content)) returning * into moment;
 update public.diary_stories set followup_date=null,updated_at=clock_timestamp() where id=p_story_id and user_id=p_owner;
 return jsonb_build_object('moment',to_jsonb(moment),'entryId',entry.id);
end; $$;
revoke all on function public.create_diary_story(uuid,uuid,text,text,date,uuid),public.update_diary_story(uuid,uuid,timestamptz,text,text,date,text,text),public.append_diary_story_moment(uuid,uuid,uuid,date,text) from public,anon,authenticated,service_role;
grant execute on function public.create_diary_story(uuid,uuid,text,text,date,uuid),public.update_diary_story(uuid,uuid,timestamptz,text,text,date,text,text),public.append_diary_story_moment(uuid,uuid,uuid,date,text) to service_role;
commit;
