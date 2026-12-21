begin;
create table public.finance_plans (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
 kind text not null check(kind in ('budget','monthly')),
 starts date not null,
 category text not null check(length(category) between 1 and 100),
 amount numeric(16,2) not null check(amount>0),
 direction text not null default 'expense' check(direction in ('income','expense')),
 title text not null default '' check(length(title)<=120),
 check(kind <> 'budget' or (extract(day from starts)=1 and direction='expense'))
);
create unique index finance_budget_once on public.finance_plans(owner,starts,category) where kind='budget';
create index finance_plans_owner on public.finance_plans(owner,starts);
alter table public.finance_plans enable row level security;
revoke all on public.finance_plans from public,anon,authenticated;
grant select,insert,update,delete on public.finance_plans to authenticated;
create policy own_plans on public.finance_plans for all to authenticated
using (owner=(select auth.uid())) with check (owner=(select auth.uid()));
alter table public.transactions
 add column finance_ref text,
 add column asset_kind text check(asset_kind in ('Investment','Property')),
 add column asset_name text check(length(asset_name) between 1 and 100),
 add constraint asset_pair check((asset_kind is null)=(asset_name is null));
create unique index finance_post_once on public.transactions(finance_ref) where finance_ref is not null;
commit;
