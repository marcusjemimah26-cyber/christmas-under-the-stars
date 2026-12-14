\set ON_ERROR_STOP 1
\pset pager off
-- setup admin + non-admin users
insert into auth.users(id,email) values ('11111111-1111-1111-1111-111111111111','admin@test'),('22222222-2222-2222-2222-222222222222','rando@test');
insert into public.admins(user_id) values ('11111111-1111-1111-1111-111111111111');

create or replace function pg_temp.assert(c boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(c,false) then raise exception 'ASSERT FAILED: %', msg; end if; raise notice 'PASS: %', msg; end $$;

-- ===== as admin =====
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}',false);
select pg_temp.assert(public.is_admin(), 'admin recognised');
insert into attendees(full_name,tickets_purchased) values ('  Adaeze   Okafor ',5),('Tunde Bakare',2),('Chioma Eze',0);
insert into attendees(full_name,tickets_purchased,attendee_code) values ('Known Code',1,'cbg-test01');
select pg_temp.assert((select full_name from attendees where full_name like 'Adaeze%')='Adaeze Okafor','name normalised');
select pg_temp.assert((select attendee_code from attendees where full_name='Known Code')='CBG-TEST01','code upper-cased');
select pg_temp.assert((select count(*) from attendees where attendee_code ~ '^CBG-[2-9A-HJKMNP-Z]{6}$')=3,'codes auto-generated');
select pg_temp.assert(public.admin_import_attendees('[{"full_name":"tunde  bakare","tickets":3},{"full_name":"New Person","tickets":4},{"full_name":"x","tickets":1},{"full_name":"Neg","tickets":-1}]'::jsonb)
  = '{"inserted":1,"updated":1,"unchanged":0,"skipped":[{"name":"x","reason":"Invalid name"},{"name":"Neg","reason":"Invalid ticket number"}]}'::jsonb, 'import: update by name, insert new, skip invalid');
reset role;

-- ===== as anon =====
set role anon;
select set_config('request.jwt.claims','{"role":"anon"}',false);
select set_config('request.headers','{"x-forwarded-for":"1.2.3.4"}',false);
do $$ begin perform * from attendees; raise exception 'anon could read attendees'; exception when insufficient_privilege then raise notice 'PASS: anon cannot read attendees'; end $$;
do $$ begin perform * from tickets; raise exception 'anon could read tickets'; exception when insufficient_privilege then raise notice 'PASS: anon cannot read tickets'; end $$;
do $$ begin perform * from winners; raise exception 'x'; exception when insufficient_privilege then raise notice 'PASS: anon cannot read winners'; end $$;
do $$ begin perform * from attendee_overview; raise exception 'x'; exception when insufficient_privilege then raise notice 'PASS: anon cannot read overview'; end $$;
do $$ begin insert into attendees(full_name,tickets_purchased) values('Hacker',99); raise exception 'x'; exception when insufficient_privilege then raise notice 'PASS: anon cannot insert'; end $$;
do $$ begin perform public.draw_winner(null); raise exception 'x'; exception when insufficient_privilege then raise notice 'PASS: anon cannot draw'; end $$;
do $$ begin perform public._allocate_tickets(gen_random_uuid()); raise exception 'x'; exception when insufficient_privilege then raise notice 'PASS: anon cannot call internal allocate'; end $$;
do $$ begin perform public.admin_import_attendees('[]'); raise exception 'x'; exception when insufficient_privilege then raise notice 'PASS: anon cannot import'; end $$;
do $$ begin perform public.admin_stats(); raise exception 'x'; exception when insufficient_privilege then raise notice 'PASS: anon cannot read stats'; end $$;
reset role;

create temp table codes as select full_name, attendee_code from attendees;
grant select on codes to anon;
set role anon;
select set_config('request.headers','{"x-forwarded-for":"1.2.3.4"}',false);

select pg_temp.assert((public.claim_tickets('Adaeze Okafor','WRONG-CODE')->>'error')='not_found','wrong code rejected');
select pg_temp.assert((public.claim_tickets('Tunde Bakare',(select attendee_code from codes where full_name='Adaeze Okafor'))->>'error')='not_found','someone else''s code rejected');
select pg_temp.assert((public.claim_tickets('','')->>'error')='invalid_input','empty input rejected');

-- correct claim, flexible formatting
select pg_temp.assert(jsonb_array_length(public.claim_tickets('okafor ADAEZE', lower(replace((select attendee_code from codes where full_name='Adaeze Okafor'),'-',' ')))->'attendee'->'tickets')=5,'5 tickets generated, name order/case/code format tolerant');
select pg_temp.assert((public.claim_tickets('Adaeze Okafor',(select attendee_code from codes where full_name='Adaeze Okafor'))->>'newly_generated')::int=0,'second call generates nothing (idempotent)');
select pg_temp.assert(jsonb_array_length(public.claim_tickets('Adaeze Okafor',(select attendee_code from codes where full_name='Adaeze Okafor'))->'attendee'->'tickets')=5,'still exactly 5 tickets');
select pg_temp.assert((public.claim_tickets('Adaeze Okafor',(select attendee_code from codes where full_name='Adaeze Okafor'))->'attendee'->'tickets'->0->>'ticket_number')='CUS-001','first ticket is CUS-001');
-- code without prefix
select pg_temp.assert(jsonb_array_length(public.claim_tickets('Tunde Bakare',substr((select attendee_code from codes where full_name='Tunde Bakare'),5))->'attendee'->'tickets')=3,'code without CBG- prefix accepted; updated count 3 used');
select pg_temp.assert(jsonb_array_length(public.claim_tickets('Chioma Eze',(select attendee_code from codes where full_name='Chioma Eze'))->'attendee'->'tickets')=0,'0 purchased -> 0 tickets');
reset role;

select pg_temp.assert((select count(*) from tickets)=8,'8 tickets total in DB');
select pg_temp.assert((select string_agg(ticket_number,',' order by seq) from tickets)='CUS-001,CUS-002,CUS-003,CUS-004,CUS-005,CUS-006,CUS-007,CUS-008','sequential unique numbers');

-- admin: cannot reduce below generated; can increase; increase then claim gives more
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}',false);
do $$ begin update attendees set tickets_purchased=2 where full_name='Adaeze Okafor'; raise exception 'x'; exception when raise_exception then raise notice 'PASS: cannot reduce below generated'; end $$;
update attendees set tickets_purchased=6 where full_name='Adaeze Okafor';
select pg_temp.assert((public.admin_generate_tickets((select id from attendees where full_name='Adaeze Okafor'))->>'newly_generated')::int=1,'admin generates only the 1 extra ticket');
select pg_temp.assert((select tickets_generated from attendee_overview where full_name='Adaeze Okafor')=6,'overview shows 6 generated');
select pg_temp.assert((select ticket_numbers[6] from attendee_overview where full_name='Adaeze Okafor')='CUS-009','new ticket continues sequence CUS-009');
select pg_temp.assert((public.admin_stats()->>'tickets_sold')::int=14 and (public.admin_stats()->>'tickets_generated')::int=9,'stats correct');

-- draws: 9 tickets, draw all 9, never repeat, then no eligible
do $$ declare i int; r jsonb; begin
  for i in 1..9 loop r := public.draw_winner('Prize '||i); if not (r->>'ok')::boolean then raise exception 'draw failed'; end if; end loop;
  r := public.draw_winner(null);
  if r->>'error' <> 'no_eligible_tickets' then raise exception 'expected exhaustion'; end if;
  raise notice 'PASS: 9 draws, then no eligible tickets';
end $$;
select pg_temp.assert((select count(distinct ticket_id) from winners)=9,'all 9 winners distinct tickets');
select pg_temp.assert((public.admin_reset_winners('RESET WINNERS')->>'deleted')::int=9,'reset winners');
reset role;

-- non-admin authenticated user sees nothing and cannot act
set role authenticated;
select set_config('request.jwt.claims','{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}',false);
select pg_temp.assert((select count(*) from attendees)=0,'non-admin logged-in user sees 0 attendees (RLS)');
select pg_temp.assert((select count(*) from tickets)=0,'non-admin sees 0 tickets');
do $$ begin perform public.draw_winner(null); raise exception 'x'; exception when insufficient_privilege then raise notice 'PASS: non-admin cannot draw'; end $$;
do $$ begin perform public.admin_stats(); raise exception 'x'; exception when insufficient_privilege then raise notice 'PASS: non-admin cannot read stats'; end $$;
update attendees set tickets_purchased=100;  -- silently affects 0 rows under RLS
reset role;
select pg_temp.assert((select max(tickets_purchased) from attendees)<100,'non-admin update had no effect');

-- rate limiting
set role anon;
select set_config('request.headers','{"x-forwarded-for":"9.9.9.9"}',false);
do $$ declare i int; r jsonb; begin
  for i in 1..8 loop r := public.claim_tickets('Tunde Bakare','CBG-BAD'||i); end loop;
  r := public.claim_tickets('Tunde Bakare',(select attendee_code from codes where full_name='Tunde Bakare'));
  if r->>'error' <> 'rate_limited' then raise exception 'expected rate limit, got %', r; end if;
  raise notice 'PASS: repeated failures for a name are rate limited';
end $$;
reset role;

-- randomness sanity: distribution of _secure_random_int
select pg_temp.assert((select max(c)-min(c) < 400 from (select count(*) c from generate_series(1,20000) g, lateral (select public._secure_random_int(10) v) x group by v) s) and (select count(distinct public._secure_random_int(10)) from generate_series(1,2000))=10,'secure random int uniform over 0..9');
select 'ALL TESTS PASSED' as result;
