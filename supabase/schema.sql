-- =====================================================================
--  Christmas Under the Stars — CBGSA, University of Lagos
--  Supabase database schema
--
--  HOW TO USE: Supabase dashboard -> SQL Editor -> New query ->
--  paste this whole file -> Run.  It is safe to run more than once.
--
--  Security model
--  * Public visitors (role "anon") can NOT read or write any table.
--    The ONLY thing they can do is call claim_tickets(name, code).
--  * Ticket numbers are allocated inside Postgres, in one transaction,
--    with row locks, so an attendee can never get more tickets than
--    they paid for and numbers are unique across the whole database.
--  * Admins are Supabase Auth users whose id is in public.admins.
--    Every admin table/function checks public.is_admin().
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- Helper functions (pure)
-- ---------------------------------------------------------------------

-- Name comparison key: lower-case, punctuation removed, words sorted.
-- "Doe, John" / "john   doe" / "JOHN DOE" all give "doe john".
create or replace function public.name_key(p text)
returns text language sql immutable parallel safe set search_path = '' as $$
  select coalesce(string_agg(w, ' ' order by w), '')
  from regexp_split_to_table(
         lower(regexp_replace(coalesce(p, ''), '[^[:alnum:][:space:]]', ' ', 'g')),
         '\s+') as w
  where w <> ''
$$;

-- Code comparison key: upper-case letters and digits only.
create or replace function public.code_key(p text)
returns text language sql immutable parallel safe set search_path = '' as $$
  select upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g'))
$$;

create or replace function public.format_ticket_number(n bigint)
returns text language sql immutable parallel safe set search_path = '' as $$
  select 'CUS-' || case when n < 1000 then lpad(n::text, 3, '0') else n::text end
$$;

-- Cryptographically secure uniform random integer in [0, p_max).
-- Uses rejection sampling so every value is exactly equally likely.
create or replace function public._secure_random_int(p_max integer)
returns integer language plpgsql volatile set search_path = '' as $$
declare
  v_limit bigint;
  v bigint;
begin
  if p_max is null or p_max < 1 then
    raise exception 'p_max must be >= 1';
  end if;
  v_limit := (4294967296 / p_max) * p_max;
  loop
    v := ('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint;
    if v < 0 then v := v + 4294967296; end if;
    exit when v < v_limit;
  end loop;
  return (v % p_max)::integer;
end $$;

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------

create table if not exists public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.attendees (
  id                uuid primary key default gen_random_uuid(),
  full_name         text not null check (char_length(btrim(full_name)) between 2 and 120),
  attendee_code     text not null check (attendee_code ~ '^[A-Z0-9-]{4,24}$'),
  tickets_purchased integer not null default 0 check (tickets_purchased between 0 and 1000),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create unique index if not exists attendees_code_key_idx on public.attendees (public.code_key(attendee_code));
create index if not exists attendees_name_key_idx on public.attendees (public.name_key(full_name));

create table if not exists public.tickets (
  id            uuid primary key default gen_random_uuid(),
  seq           bigint not null unique,
  ticket_number text not null unique,
  attendee_id   uuid not null references public.attendees (id) on delete cascade,
  created_at    timestamptz not null default now()
);
create index if not exists tickets_attendee_idx on public.tickets (attendee_id);

-- Single-row counter that hands out ticket numbers (gap-free, never reused).
create table if not exists public.raffle_counter (
  id          integer primary key default 1 check (id = 1),
  last_number bigint not null default 0
);
insert into public.raffle_counter (id, last_number) values (1, 0) on conflict (id) do nothing;

create table if not exists public.winners (
  id            uuid primary key default gen_random_uuid(),
  draw_order    integer not null,
  ticket_id     uuid unique references public.tickets (id) on delete set null,
  ticket_number text not null unique,
  attendee_id   uuid references public.attendees (id) on delete set null,
  attendee_name text not null,
  prize         text,
  drawn_at      timestamptz not null default now(),
  drawn_by      uuid
);

-- Log of public lookup attempts, used for rate limiting brute force.
create table if not exists public.claim_attempts (
  id         bigint generated always as identity primary key,
  name_key   text,
  code_key   text,
  ip         text,
  success    boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists claim_attempts_created_idx on public.claim_attempts (created_at);

-- ---------------------------------------------------------------------
-- Attendee code generator  (e.g. CBG-7K4M9P; no 0/O/1/I/L to avoid typos)
-- ---------------------------------------------------------------------
create or replace function public.generate_attendee_code()
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  b bytea;
  c text;
begin
  loop
    b := extensions.gen_random_bytes(6);
    c := 'CBG-';
    for i in 0..5 loop
      c := c || substr(alphabet, (get_byte(b, i) % 31) + 1, 1);
    end loop;
    exit when not exists (
      select 1 from public.attendees a where public.code_key(a.attendee_code) = public.code_key(c));
  end loop;
  return c;
end $$;

-- ---------------------------------------------------------------------
-- Triggers on attendees
-- ---------------------------------------------------------------------
create or replace function public.attendees_before_write()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_generated integer;
begin
  new.full_name := regexp_replace(btrim(new.full_name), '\s+', ' ', 'g');
  if new.attendee_code is null or btrim(new.attendee_code) = '' then
    new.attendee_code := public.generate_attendee_code();
  else
    new.attendee_code := upper(regexp_replace(btrim(new.attendee_code), '\s+', '', 'g'));
  end if;

  if tg_op = 'UPDATE' then
    new.updated_at := now();
    select count(*) into v_generated from public.tickets t where t.attendee_id = new.id;
    if new.tickets_purchased < v_generated then
      raise exception 'This attendee already has % generated ticket(s); the purchased number cannot be set lower than that.', v_generated
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists attendees_before_write on public.attendees;
create trigger attendees_before_write
  before insert or update on public.attendees
  for each row execute function public.attendees_before_write();

-- ---------------------------------------------------------------------
-- Admin check
-- ---------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;

-- ---------------------------------------------------------------------
-- Ticket allocation (internal — never callable directly by clients)
-- ---------------------------------------------------------------------
create or replace function public._allocate_tickets(p_attendee_id uuid)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare
  v_purchased integer;
  v_existing  integer;
  v_needed    integer;
  v_last      bigint;
begin
  -- Lock this attendee's row: concurrent requests for the same attendee
  -- (double taps, two phones, refresh spam) are serialised here.
  select tickets_purchased into v_purchased
    from public.attendees where id = p_attendee_id for update;
  if not found then
    raise exception 'Attendee not found';
  end if;

  select count(*) into v_existing from public.tickets where attendee_id = p_attendee_id;
  v_needed := v_purchased - v_existing;
  if v_needed <= 0 then
    return 0;
  end if;

  -- Reserve a block of numbers; the UPDATE locks the counter row so
  -- two attendees can never receive the same number.
  update public.raffle_counter
     set last_number = last_number + v_needed
   where id = 1
  returning last_number into v_last;

  insert into public.tickets (seq, ticket_number, attendee_id)
  select n, public.format_ticket_number(n), p_attendee_id
    from generate_series(v_last - v_needed + 1, v_last) as n;

  return v_needed;
end $$;

create or replace function public._attendee_payload(p_attendee_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'full_name', a.full_name,
    'attendee_code', a.attendee_code,
    'tickets_purchased', a.tickets_purchased,
    'tickets', coalesce((
      select jsonb_agg(jsonb_build_object(
               'ticket_number', t.ticket_number,
               'created_at', t.created_at) order by t.seq)
        from public.tickets t where t.attendee_id = a.id), '[]'::jsonb))
  from public.attendees a where a.id = p_attendee_id
$$;

-- ---------------------------------------------------------------------
-- PUBLIC: claim / retrieve raffle tickets
-- Returns {ok:true, attendee:{...}} or {ok:false, error:'...'}
-- Idempotent: calling it again only returns the same tickets.
-- ---------------------------------------------------------------------
create or replace function public.claim_tickets(p_full_name text, p_code text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_name_key text := public.name_key(p_full_name);
  v_code_key text := public.code_key(p_code);
  v_ip       text;
  v_headers  jsonb;
  v_fail_ip   integer;
  v_fail_name integer;
  v_fail_code integer;
  v_id       uuid;
  v_added    integer;
begin
  if char_length(coalesce(p_full_name, '')) > 200 or char_length(coalesce(p_code, '')) > 40 then
    return jsonb_build_object('ok', false, 'error', 'invalid_input');
  end if;
  if v_name_key = '' or char_length(v_code_key) < 4 then
    return jsonb_build_object('ok', false, 'error', 'invalid_input');
  end if;

  begin
    v_headers := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    v_headers := null;
  end;
  v_ip := coalesce(v_headers ->> 'cf-connecting-ip',
                   split_part(v_headers ->> 'x-forwarded-for', ',', 1),
                   v_headers ->> 'x-real-ip');

  -- Rate limiting (failed attempts in the last 15 minutes)
  select count(*) filter (where v_ip is not null and ip = v_ip),
         count(*) filter (where name_key = v_name_key),
         count(*) filter (where code_key = v_code_key)
    into v_fail_ip, v_fail_name, v_fail_code
    from public.claim_attempts
   where success = false and created_at > now() - interval '15 minutes';

  if v_fail_ip >= 20 or v_fail_name >= 8 or v_fail_code >= 8 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;

  select a.id into v_id
    from public.attendees a
   where (public.code_key(a.attendee_code) = v_code_key
          or public.code_key(a.attendee_code) = 'CBG' || v_code_key)
     and public.name_key(a.full_name) = v_name_key
   limit 1;

  if v_id is null then
    insert into public.claim_attempts (name_key, code_key, ip, success)
    values (v_name_key, v_code_key, v_ip, false);
    -- housekeeping
    delete from public.claim_attempts where created_at < now() - interval '2 days';
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  v_added := public._allocate_tickets(v_id);

  insert into public.claim_attempts (name_key, code_key, ip, success)
  values (v_name_key, v_code_key, v_ip, true);

  return jsonb_build_object('ok', true, 'newly_generated', v_added,
                            'attendee', public._attendee_payload(v_id));
end $$;

-- ---------------------------------------------------------------------
-- ADMIN functions
-- ---------------------------------------------------------------------
create or replace function public._require_admin()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;
end $$;

create or replace function public.admin_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_admin();
  return jsonb_build_object(
    'attendees',         (select count(*) from public.attendees),
    'tickets_sold',      (select coalesce(sum(tickets_purchased), 0) from public.attendees),
    'tickets_generated', (select count(*) from public.tickets),
    'eligible',          (select count(*) from public.tickets t
                           where not exists (select 1 from public.winners w where w.ticket_id = t.id)),
    'winners',           (select count(*) from public.winners));
end $$;

-- Generate tickets for an attendee from the dashboard (e.g. someone
-- without a phone). Same rules as the public function.
create or replace function public.admin_generate_tickets(p_attendee_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_added integer;
begin
  perform public._require_admin();
  v_added := public._allocate_tickets(p_attendee_id);
  return jsonb_build_object('ok', true, 'newly_generated', v_added,
                            'attendee', public._attendee_payload(p_attendee_id));
end $$;

-- Bulk import. p_rows = [{"full_name": "...", "tickets": 3, "code": "optional"}]
-- * If a code is given and exists  -> that record is updated.
-- * Else if exactly one attendee has the same name -> ticket count updated.
-- * Else -> new attendee created (code auto-generated unless provided).
create or replace function public.admin_import_attendees(p_rows jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  r          record;
  v_name     text;
  v_code     text;
  v_matches  integer;
  v_id       uuid;
  v_gen      integer;
  v_inserted integer := 0;
  v_updated  integer := 0;
  v_unchanged integer := 0;
  v_skipped  jsonb := '[]'::jsonb;
begin
  perform public._require_admin();
  if jsonb_typeof(p_rows) <> 'array' then
    raise exception 'Expected an array of rows';
  end if;

  for r in select * from jsonb_to_recordset(p_rows) as x(full_name text, tickets integer, code text)
  loop
    v_name := regexp_replace(btrim(coalesce(r.full_name, '')), '\s+', ' ', 'g');
    v_code := nullif(upper(regexp_replace(btrim(coalesce(r.code, '')), '\s+', '', 'g')), '');

    if char_length(v_name) < 2 or char_length(v_name) > 120 then
      v_skipped := v_skipped || jsonb_build_object('name', r.full_name, 'reason', 'Invalid name');
      continue;
    end if;
    if r.tickets is null or r.tickets < 0 or r.tickets > 1000 then
      v_skipped := v_skipped || jsonb_build_object('name', v_name, 'reason', 'Invalid ticket number');
      continue;
    end if;
    if v_code is not null and v_code !~ '^[A-Z0-9-]{4,24}$' then
      v_skipped := v_skipped || jsonb_build_object('name', v_name, 'reason', 'Invalid attendee code');
      continue;
    end if;

    v_id := null;
    if v_code is not null then
      select id into v_id from public.attendees where public.code_key(attendee_code) = public.code_key(v_code);
    end if;
    if v_id is null then
      select count(*), min(id::text)::uuid into v_matches, v_id
        from public.attendees where public.name_key(full_name) = public.name_key(v_name);
      if v_matches > 1 then
        v_skipped := v_skipped || jsonb_build_object('name', v_name,
          'reason', 'More than one attendee already has this name — edit manually');
        continue;
      end if;
      if v_matches = 0 then v_id := null; end if;
    end if;

    if v_id is null then
      insert into public.attendees (full_name, tickets_purchased, attendee_code)
      values (v_name, r.tickets, v_code);
      v_inserted := v_inserted + 1;
    else
      select count(*) into v_gen from public.tickets where attendee_id = v_id;
      if r.tickets < v_gen then
        v_skipped := v_skipped || jsonb_build_object('name', v_name,
          'reason', format('Already has %s generated ticket(s); cannot reduce to %s', v_gen, r.tickets));
        continue;
      end if;
      if exists (select 1 from public.attendees where id = v_id and tickets_purchased = r.tickets) then
        v_unchanged := v_unchanged + 1;
      else
        update public.attendees set tickets_purchased = r.tickets where id = v_id;
        v_updated := v_updated + 1;
      end if;
    end if;
  end loop;

  return jsonb_build_object('inserted', v_inserted, 'updated', v_updated,
                            'unchanged', v_unchanged, 'skipped', v_skipped);
end $$;

-- ---------------------------------------------------------------------
-- ADMIN: live raffle draw
-- ---------------------------------------------------------------------
create or replace function public.draw_winner(p_prize text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_eligible integer;
  v_pick     integer;
  v_ticket   record;
  v_order    integer;
  v_winner   public.winners;
begin
  perform public._require_admin();
  -- Only one draw at a time.
  perform pg_advisory_xact_lock(hashtext('cus_raffle_draw'));

  select count(*) into v_eligible
    from public.tickets t
   where not exists (select 1 from public.winners w where w.ticket_id = t.id);

  if v_eligible = 0 then
    return jsonb_build_object('ok', false, 'error', 'no_eligible_tickets');
  end if;

  v_pick := public._secure_random_int(v_eligible);

  select t.id, t.ticket_number, t.attendee_id, a.full_name
    into v_ticket
    from public.tickets t
    join public.attendees a on a.id = t.attendee_id
   where not exists (select 1 from public.winners w where w.ticket_id = t.id)
   order by t.seq
  offset v_pick limit 1;

  select coalesce(max(draw_order), 0) + 1 into v_order from public.winners;

  insert into public.winners (draw_order, ticket_id, ticket_number, attendee_id, attendee_name, prize, drawn_by)
  values (v_order, v_ticket.id, v_ticket.ticket_number, v_ticket.attendee_id, v_ticket.full_name,
          nullif(btrim(coalesce(p_prize, '')), ''), auth.uid())
  returning * into v_winner;

  return jsonb_build_object('ok', true,
    'eligible_before', v_eligible,
    'winner', to_jsonb(v_winner));
end $$;

create or replace function public.admin_reset_winners(p_confirm text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v integer;
begin
  perform public._require_admin();
  if p_confirm is distinct from 'RESET WINNERS' then
    raise exception 'Confirmation text did not match';
  end if;
  delete from public.winners where true;
  get diagnostics v = row_count;
  return jsonb_build_object('ok', true, 'deleted', v);
end $$;

-- Wipes attendees, tickets and winners and restarts numbering at CUS-001.
-- Intended for clearing test data before the real upload.
create or replace function public.admin_clear_all(p_confirm text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_admin();
  if p_confirm is distinct from 'DELETE EVERYTHING' then
    raise exception 'Confirmation text did not match';
  end if;
  delete from public.winners where true;
  delete from public.tickets where true;
  delete from public.attendees where true;
  delete from public.claim_attempts where true;
  update public.raffle_counter set last_number = 0 where id = 1;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------------
-- PUBLIC: get tickets by name only
-- ---------------------------------------------------------------------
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

-- ---------------------------------------------------------------------
-- PUBLIC: winners list (/winners page)
-- ---------------------------------------------------------------------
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

-- ---------------------------------------------------------------------
-- Admin view
-- ---------------------------------------------------------------------
drop view if exists public.attendee_overview;
create view public.attendee_overview with (security_invoker = true) as
select a.id, a.full_name, a.attendee_code, a.tickets_purchased, a.created_at, a.updated_at,
       count(t.id)::integer as tickets_generated,
       coalesce(array_agg(t.ticket_number order by t.seq) filter (where t.id is not null), '{}') as ticket_numbers
  from public.attendees a
  left join public.tickets t on t.attendee_id = a.id
 group by a.id;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.admins         enable row level security;
alter table public.attendees      enable row level security;
alter table public.tickets        enable row level security;
alter table public.raffle_counter enable row level security;
alter table public.winners        enable row level security;
alter table public.claim_attempts enable row level security;

drop policy if exists "admins read attendees"   on public.attendees;
drop policy if exists "admins insert attendees" on public.attendees;
drop policy if exists "admins update attendees" on public.attendees;
drop policy if exists "admins delete attendees" on public.attendees;
drop policy if exists "admins read tickets"     on public.tickets;
drop policy if exists "admins read winners"     on public.winners;
drop policy if exists "admins read own row"     on public.admins;

create policy "admins read attendees"   on public.attendees for select to authenticated using (public.is_admin());
create policy "admins insert attendees" on public.attendees for insert to authenticated with check (public.is_admin());
create policy "admins update attendees" on public.attendees for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins delete attendees" on public.attendees for delete to authenticated using (public.is_admin());
create policy "admins read tickets"     on public.tickets   for select to authenticated using (public.is_admin());
create policy "admins read winners"     on public.winners   for select to authenticated using (public.is_admin());
create policy "admins read own row"     on public.admins    for select to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------------
-- Privileges (defence in depth on top of RLS)
-- ---------------------------------------------------------------------
revoke all on public.admins, public.attendees, public.tickets, public.raffle_counter,
              public.winners, public.claim_attempts, public.attendee_overview
  from anon, authenticated;

grant select, insert, update, delete on public.attendees to authenticated;
grant select on public.tickets, public.winners, public.attendee_overview, public.admins to authenticated;

-- Functions: nothing is executable unless granted below.
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function public.claim_tickets(text, text)            to anon, authenticated;
grant execute on function public.get_public_winners()                 to anon, authenticated;
grant execute on function public.claim_tickets_by_name(text)          to anon, authenticated;
grant execute on function public.is_admin()                           to authenticated;
grant execute on function public.admin_stats()                        to authenticated;
grant execute on function public.admin_generate_tickets(uuid)         to authenticated;
grant execute on function public.admin_import_attendees(jsonb)        to authenticated;
grant execute on function public.draw_winner(text)                    to authenticated;
grant execute on function public.admin_reset_winners(text)            to authenticated;
grant execute on function public.admin_clear_all(text)                to authenticated;
-- Used inside RLS policies / column defaults / the view:
grant execute on function public.name_key(text)                       to authenticated;
grant execute on function public.code_key(text)                       to authenticated;
grant execute on function public.generate_attendee_code()             to authenticated;
