-- Isolated fictitious users: no provider calls, fixtures removed at the end.
insert into auth.users(id,email) values('10000000-0000-4000-8000-000000000101','stories-a@example.test'),('10000000-0000-4000-8000-000000000102','stories-b@example.test');
insert into public.diary_entries(id,user_id,date,content) values
('20000000-0000-4000-8000-000000000101','10000000-0000-4000-8000-000000000101','2020-01-01','Una conversación pendiente antigua.'),
('20000000-0000-4000-8000-000000000102','10000000-0000-4000-8000-000000000102','2020-01-01','Privado de otra cuenta.'),
('20000000-0000-4000-8000-000000000103','10000000-0000-4000-8000-000000000101','2020-01-02','Texto previo que debe conservarse.');
set local role service_role;
do $$ declare a uuid:='10000000-0000-4000-8000-000000000101'; b uuid:='10000000-0000-4000-8000-000000000102'; st jsonb; item jsonb; updated jsonb; saved text; version text; begin
 st:=public.create_diary_story(a,'30000000-0000-4000-8000-000000000101','Conversación','¿Cómo fue?','2020-01-02','20000000-0000-4000-8000-000000000101');
 perform test.ok(st->>'source_date'='2020-01-01','story links original diary date rather than creation timestamp');
 perform test.ok(public.create_diary_story(a,'30000000-0000-4000-8000-000000000101','Conversación','¿Cómo fue?','2020-01-02','20000000-0000-4000-8000-000000000101')->>'id'=st->>'id','create request retry is idempotent');
 perform test.raises(format('select public.create_diary_story(%L,%L,%L,%L,null,%L)',a,'30000000-0000-4000-8000-000000000102','Otra','¿Qué pasó?','20000000-0000-4000-8000-000000000102'),'P0002','cross-owner source rejected');
 perform test.raises(format('insert into public.diary_stories(user_id,request_id,title,question,source_entry_id) values(%L,gen_random_uuid(),%L,%L,%L)',a,'Bad','Question','20000000-0000-4000-8000-000000000102'),'23503','database FK rejects a foreign source even for a privileged writer');
 item:=public.append_diary_story_moment(a,(st->>'id')::uuid,'40000000-0000-4000-8000-000000000101','2020-01-02','Pudimos hablar con calma.');
 select content into saved from public.diary_entries where id='20000000-0000-4000-8000-000000000103';
 perform test.ok(saved=E'Texto previo que debe conservarse.\n\nConversación\nPudimos hablar con calma.','append preserves existing diary content');
 perform public.append_diary_story_moment(a,(st->>'id')::uuid,'40000000-0000-4000-8000-000000000101','2020-01-02','Pudimos hablar con calma.');
 perform test.ok((select content=saved from public.diary_entries where id='20000000-0000-4000-8000-000000000103'),'retried answer is not appended twice');
 perform test.raises(format('select public.append_diary_story_moment(%L,%L,%L,%L,%L)',a,st->>'id','40000000-0000-4000-8000-000000000101','2020-01-02','Changed'),'P0001','idempotency key cannot silently save different text');
 perform test.raises(format('select public.append_diary_story_moment(%L,%L,gen_random_uuid(),%L,%L)',b,st->>'id','2020-01-02','Other owner'),'P0002','cross-owner answer rejected');
 perform test.ok((select followup_date is null from public.diary_stories where id=(st->>'id')::uuid),'answer clears scheduled prompt without closing the story');
 select updated_at::text into version from public.diary_stories where id=(st->>'id')::uuid;
 updated:=public.update_diary_story(a,(st->>'id')::uuid,version::timestamptz,'Título corregido','¿Cómo continúa?',null,'closed','Hablar sin prisas ayuda.');
 perform test.raises(format('select public.update_diary_story(%L,%L,%L,%L,%L,null,%L,%L)',a,st->>'id',version,'Stale','Question','active',''),'P0001','stale story edit rejected');
 perform test.raises(format('select public.append_diary_story_moment(%L,%L,gen_random_uuid(),%L,%L)',a,st->>'id','2020-01-02','Closed answer'),'P0001','closed story requires explicit reopen');
 perform public.create_diary_story(a,gen_random_uuid(),'One','Question',null,null);
 perform public.create_diary_story(a,gen_random_uuid(),'Two','Question',null,null);
 perform public.create_diary_story(a,gen_random_uuid(),'Three','Question',null,null);
 perform test.raises(format('select public.create_diary_story(%L,gen_random_uuid(),%L,%L,null,null)',a,'Four','Question'),'P0001','three active story cap');
 perform test.raises(format('select public.update_diary_story(%L,%L,%L,%L,%L,null,%L,%L)',a,st->>'id',updated->>'updated_at','Title','Question','active',''),'P0001','reopening respects active cap');
 perform test.ok((select count(*)=1 from public.diary_story_moments where user_id=a),'one persisted moment');
end $$;
reset role;
select test.ok(not has_table_privilege('authenticated','public.diary_stories','SELECT'),'browser has no unnecessary direct read grant');
-- Test the RLS predicate independently of the deliberately restrictive production grants.
grant select on public.diary_stories,public.diary_story_moments to authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000102',true);
set local role authenticated;
select test.ok((select count(*)=0 from public.diary_stories),'other owner cannot select stories');
select test.ok((select count(*)=0 from public.diary_story_moments),'other owner cannot select moments');
select test.raises('select public.create_diary_story(gen_random_uuid(),gen_random_uuid(),''X'',''Q'',null,null)','42501','browser cannot call privileged create');
select test.raises('insert into public.diary_stories(user_id,request_id,title,question) values(auth.uid(),gen_random_uuid(),''X'',''Q'')','42501','browser cannot bypass server writes');
select test.raises('truncate public.diary_stories','42501','browser cannot truncate stories');
reset role;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000101',true);
set local role authenticated;
select test.ok((select count(*)=4 from public.diary_stories),'owner can read all own active and closed stories');
select test.ok((select count(*)=1 from public.diary_story_moments),'owner can read own moments');
reset role;
revoke select on public.diary_stories,public.diary_story_moments from authenticated;
set local role anon;
select test.raises('select * from public.diary_stories','42501','anonymous story access denied');
select test.raises('select * from public.diary_story_moments','42501','anonymous moment access denied');
reset role;
delete from public.diary_entries where user_id='10000000-0000-4000-8000-000000000101';
select test.ok((select count(*)=1 from public.diary_story_moments where user_id='10000000-0000-4000-8000-000000000101' and entry_id is null),'deleted diary entries are explicitly unlinked from independent story memories');
delete from auth.users where id in('10000000-0000-4000-8000-000000000101','10000000-0000-4000-8000-000000000102');
select test.ok((select count(*)=0 from public.diary_stories),'account deletion cascades stories');
select test.ok((select count(*)=0 from public.diary_story_moments),'account deletion cascades moments');
