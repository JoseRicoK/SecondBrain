-- Courtesy access for every current and future account, with no scheduled expiry.
-- Disable with a later migration replacing the function body with SELECT false.
-- Billing subscriptions and existing monthly consumption remain unchanged.
create function public.complimentary_pro_enabled() returns boolean
language sql stable security invoker set search_path='' as $$ select true $$;
revoke all on function public.complimentary_pro_enabled() from public,anon,authenticated;
grant execute on function public.complimentary_pro_enabled() to service_role;

create or replace function public.reserve_usage(p_user_id uuid,p_feature text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare s public.subscriptions; quota integer; m date:=date_trunc('month',now() at time zone 'UTC')::date; c public.usage_counters; r uuid; stale integer;
begin
  if p_feature not in ('personalChatMessages','personChatMessages','statisticsAccess') then raise exception 'Unknown feature'; end if;
  -- Consistent lock order: subscription -> reservations/counters. Never hold this transaction over an AI call.
  select * into strict s from public.subscriptions where user_id=p_user_id for update;
  select case p_feature when 'personalChatMessages' then personal_chat_messages when 'personChatMessages' then person_chat_messages else statistics_access end
    into quota from public.subscription_plans where id=case when s.status='active' and (s.current_period_end is null or s.current_period_end>now()) then case when s.plan='elite' then 'elite' when public.complimentary_pro_enabled() then 'pro' else s.plan end when public.complimentary_pro_enabled() then 'pro' else 'free' end;
  insert into public.usage_counters(user_id,month,feature) values(p_user_id,m,p_feature) on conflict do nothing;
  with expired as (update public.usage_reservations set status='released' where user_id=p_user_id and month=m and feature=p_feature and status='reserved' and expires_at<=now() returning id) select count(*) into stale from expired;
  update public.usage_counters set reserved=reserved-stale where user_id=p_user_id and month=m and feature=p_feature;
  select * into c from public.usage_counters where user_id=p_user_id and month=m and feature=p_feature;
  if quota<>-1 and c.used+c.reserved>=quota then return jsonb_build_object('allowed',false,'currentUsage',c.used+c.reserved,'limit',quota); end if;
  -- One report generation at a time per owner, including unlimited plans.
  if p_feature='statisticsAccess' and c.reserved>0 then return jsonb_build_object('allowed',false,'busy',true,'currentUsage',c.used,'limit',quota); end if;
  insert into public.usage_reservations(user_id,month,feature) values(p_user_id,m,p_feature) returning id into r;
  update public.usage_counters set reserved=reserved+1,updated_at=now() where user_id=p_user_id and month=m and feature=p_feature;
  return jsonb_build_object('allowed',true,'id',r,'currentUsage',c.used+c.reserved,'limit',quota);
end; $$;

-- Administrative effective-plan counts include the launch access.
create or replace function dashboard_private.accounts(p_actor uuid) returns table(
  uid uuid,email text,display_name text,admin boolean,has_profile boolean,
  created_at timestamptz,last_login_at timestamptz,email_confirmed boolean,
  is_google_user boolean,plan text,effective_plan text,status text,
  current_period_end timestamptz,cancel_at_period_end boolean,
  stripe_customer_id text,stripe_subscription_id text
) language plpgsql stable security definer set search_path='' as $$
begin
  perform public.assert_dashboard_admin(p_actor);
  return query select u.id,coalesce(u.email,'')::text,coalesce(nullif(p.display_name,''),u.raw_user_meta_data->>'display_name',u.raw_user_meta_data->>'full_name',''),
    coalesce(p.admin,false),p.uid is not null,u.created_at,u.last_sign_in_at,u.email_confirmed_at is not null,
    coalesce(p.is_google_user,false),coalesce(s.plan,'free'),
    case when s.status='active' and (s.current_period_end is null or s.current_period_end>now()) then case when s.plan='elite' then 'elite' when public.complimentary_pro_enabled() then 'pro' else s.plan end when p.uid is not null and public.complimentary_pro_enabled() then 'pro' else 'free' end,
    coalesce(s.status,'inactive'),s.current_period_end,coalesce(s.cancel_at_period_end,false),s.stripe_customer_id,s.stripe_subscription_id
  from auth.users u left join public.profiles p on p.uid=u.id left join public.subscriptions s on s.user_id=u.id;
end $$;

