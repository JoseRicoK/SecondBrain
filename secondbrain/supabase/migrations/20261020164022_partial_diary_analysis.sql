begin;
-- Keep the existing lease/generation/content/ownership validation and atomic
-- persistence. A doubtful mention must not overwrite any person's identity.
create or replace function public.finish_partial_diary_analysis(
 p_job_id uuid,p_generation uuid,p_token uuid,p_mood jsonb,p_people jsonb,
 p_ambiguous_person_name text
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb; mention text;
begin
 mention:=nullif(left(btrim(regexp_replace(p_ambiguous_person_name,'[[:cntrl:]]',' ','g')),120),'');
 if mention is null then raise exception 'Invalid ambiguity warning' using errcode='22023'; end if;
 result:=public.finish_diary_analysis(p_job_id,p_generation,p_token,p_mood,p_people,null);
 if result->>'done'='true' then
  update public.diary_analysis_jobs set error_code='ambiguous',error_person_name=mention
  where id=p_job_id and generation=p_generation and status='done';
  return result||jsonb_build_object('partial',true);
 end if;
 return result;
end; $$;
revoke all on function public.finish_partial_diary_analysis(uuid,uuid,uuid,jsonb,jsonb,text) from public,anon,authenticated,service_role;
grant execute on function public.finish_partial_diary_analysis(uuid,uuid,uuid,jsonb,jsonb,text) to service_role;
notify pgrst,'reload schema';
commit;
