begin;
create table if not exists public.receivable_followups (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  account_key text not null check (account_key ~ '^(invoice|project):[0-9a-f-]{36}$'),
  follow_up date not null,
  primary key (user_id, account_key)
);
alter table public.receivable_followups enable row level security;
revoke all on public.receivable_followups from public, anon, authenticated;
grant select, insert, update, delete on public.receivable_followups to authenticated;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='receivable_followups' and policyname='Personal collection dates') then
    create policy "Personal collection dates" on public.receivable_followups
    for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
  end if;
end $$;
commit;
