create table public.prompts (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 120),
  prompt text not null check (length(prompt) between 1 and 1000000),
  -- a whole page to show as the preview, for a prompt that carries no React code of its own
  preview_html text check (length(preview_html) <= 1000000),
  created_at timestamptz not null default now(),
  -- the admin form already strips the 21st name; this refuses it from every other way in
  constraint prompts_no_21st check (title !~* '\y21\.?st\y' and prompt !~* '\y21\.?st\y' and preview_html !~* '\y21\.?st\y')
);

-- Sign-up is open by default in Supabase, so "logged in" is not enough: only listed users may write.
create table public.prompt_admins (user_id uuid primary key references auth.users on delete cascade);

alter table public.prompts enable row level security;
alter table public.prompt_admins enable row level security;

create policy "anyone reads prompts" on public.prompts for select using (true);

create policy "admins write prompts" on public.prompts for all to authenticated
  using ((select auth.uid()) in (select user_id from public.prompt_admins))
  with check ((select auth.uid()) in (select user_id from public.prompt_admins));

create policy "users see their own admin row" on public.prompt_admins for select to authenticated
  using (user_id = (select auth.uid()));
