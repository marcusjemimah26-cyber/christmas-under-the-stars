-- Update of 14 Dec: public Winners page + raffle tickets by name only.
-- Paste all of this into Supabase SQL Editor and click Run. Safe to run more than once.

-- Public winners list for the /winners page.
-- Shows only: draw number, ticket number, winner's name, prize, time.
-- A winner appears ~8 seconds after being drawn, so phones never
-- spoil the reveal animation on the projector.
create or replace function public.get_public_winners()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'winners', coalesce((
      select jsonb_agg(jsonb_build_object(
               'draw_order', w.draw_order,
               'ticket_number', w.ticket_number,
               'attendee_name', w.attendee_name,
               'prize', w.prize,
               'drawn_at', w.drawn_at) order by w.draw_order)
        from public.winners w
       where w.drawn_at < now() - interval '8 seconds'), '[]'::jsonb),
    'total_tickets', (select count(*) from public.tickets))
$$;
revoke execute on function public.get_public_winners() from public;
grant execute on function public.get_public_winners() to anon, authenticated;

-- Let attendees get their raffle tickets with their NAME ONLY (no code).
-- Matching ignores capital letters, punctuation and word order.
-- If there is no exact match, a name with a missing middle name still
-- matches (e.g. "Adaeze Okafor" -> "Adaeze Chioma Okafor"), but only
-- when exactly one attendee fits. Duplicate names must see the organisers.
create or replace function public.claim_tickets_by_name(p_full_name text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_key      text := public.name_key(p_full_name);
  v_tokens   text[];
  v_ip       text;
  v_headers  jsonb;
  v_fail_ip   integer;
  v_fail_name integer;
  v_ids      uuid[];
  v_id       uuid;
  v_added    integer;
begin
  if char_length(coalesce(p_full_name, '')) > 200 or v_key = '' then
    return jsonb_build_object('ok', false, 'error', 'invalid_input');
  end if;
  v_tokens := string_to_array(v_key, ' ');
  if array_length(v_tokens, 1) < 2 then
    return jsonb_build_object('ok', false, 'error', 'need_full_name');
  end if;

  begin
    v_headers := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then v_headers := null;
  end;
  v_ip := coalesce(v_headers ->> 'cf-connecting-ip',
                   split_part(v_headers ->> 'x-forwarded-for', ',', 1),
                   v_headers ->> 'x-real-ip');

  select count(*) filter (where v_ip is not null and ip = v_ip),
         count(*) filter (where name_key = v_key)
    into v_fail_ip, v_fail_name
    from public.claim_attempts
   where success = false and created_at > now() - interval '15 minutes';
  if v_fail_ip >= 30 or v_fail_name >= 10 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;

  -- 1) exact match (any word order)
  select array_agg(id) into v_ids from public.attendees where public.name_key(full_name) = v_key;
  -- 2) otherwise: every typed word appears in the registered name
  if v_ids is null then
    select array_agg(id) into v_ids from public.attendees
     where string_to_array(public.name_key(full_name), ' ') @> v_tokens;
  end if;

  if v_ids is null then
    insert into public.claim_attempts (name_key, code_key, ip, success) values (v_key, null, v_ip, false);
    delete from public.claim_attempts where created_at < now() - interval '2 days';
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if array_length(v_ids, 1) > 1 then
    return jsonb_build_object('ok', false, 'error', 'ambiguous');
  end if;

  v_id := v_ids[1];
  v_added := public._allocate_tickets(v_id);
  insert into public.claim_attempts (name_key, code_key, ip, success) values (v_key, null, v_ip, true);
  return jsonb_build_object('ok', true, 'newly_generated', v_added,
    'attendee', public._attendee_payload(v_id) - 'attendee_code');
end $$;

revoke execute on function public.claim_tickets_by_name(text) from public;
grant execute on function public.claim_tickets_by_name(text) to anon, authenticated;
