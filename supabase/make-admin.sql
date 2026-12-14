-- Run this AFTER you have created the admin user in
-- Supabase dashboard -> Authentication -> Users -> Add user.
-- Replace the email below with that user's email, then Run.
insert into public.admins (user_id)
select id from auth.users where email = 'REPLACE-WITH-ADMIN-EMAIL@example.com'
on conflict do nothing;

-- Check: should list your admin email
select u.email from public.admins a join auth.users u on u.id = a.user_id;
