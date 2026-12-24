-- Synthetic owners only, inside the disposable database test transaction.
insert into auth.users(id,email) values('10000000-0000-4000-8000-000000000031','partial-owner@test.local');
insert into public.diary_entries(id,user_id,date,content) values('20000000-0000-4000-8000-000000000031','10000000-0000-4000-8000-000000000031','2026-01-02','Con Ana y otra persona pendiente de identificar.');
do $$ declare j public.diary_analysis_jobs; claim jsonb; result jsonb; mood jsonb:='{"happiness":30,"tranquility":20,"stress":null,"sadness":null,"neutral":10}'; begin
 select * into j from public.diary_analysis_jobs where entry_id='20000000-0000-4000-8000-000000000031';
 claim:=public.claim_diary_analysis(j.id,j.generation);
 result:=public.finish_partial_diary_analysis(j.id,j.generation,'00000000-0000-4000-8000-000000000099',mood,'[]','Teresa');
 if coalesce((result->>'done')::boolean,false) then raise exception 'Invalid lease accepted'; end if;
 if exists(select 1 from public.diary_entries where id=j.entry_id and mood_analyzed_at is not null) then raise exception 'Invalid lease wrote mood'; end if;
 result:=public.finish_partial_diary_analysis(j.id,j.generation,(claim->>'token')::uuid,mood,'[{"id":"30000000-0000-4000-8000-000000000031","name":"Ana","version":null,"details":{}}]','Teresa');
 if result->>'done'<>'true' or result->>'partial'<>'true' then raise exception 'Partial analysis did not complete'; end if;
 if not exists(select 1 from public.diary_entries where id=j.entry_id and happiness=30 and stress is null and mentioned_person_ids=array['30000000-0000-4000-8000-000000000031']::uuid[]) then raise exception 'Reliable partial result not persisted'; end if;
 if not exists(select 1 from public.diary_analysis_jobs where id=j.id and status='done' and error_code='ambiguous' and error_person_name='Teresa') then raise exception 'Review warning lost'; end if;
 if exists(select 1 from public.people where user_id=j.user_id and name='Teresa') then raise exception 'Ambiguous identity invented'; end if;
 if public.claim_diary_analysis(j.id,j.generation) is not null then raise exception 'Completed job processed twice'; end if;
 if has_function_privilege('anon','public.finish_partial_diary_analysis(uuid,uuid,uuid,jsonb,jsonb,text)','EXECUTE') or has_function_privilege('authenticated','public.finish_partial_diary_analysis(uuid,uuid,uuid,jsonb,jsonb,text)','EXECUTE') then raise exception 'Browser partial finish permitted'; end if;
end $$;
delete from auth.users where id='10000000-0000-4000-8000-000000000031';
