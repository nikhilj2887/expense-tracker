begin;
alter table public.finance_plans
 add column carry boolean not null default false,
 add column shared boolean not null default false;
create table public.finance_readers (
 owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
 reader uuid not null references auth.users(id) on delete cascade,
 primary key(owner,reader), check(owner<>reader)
);
create index finance_reader_access on public.finance_readers(reader,owner);
create table public.finance_assets (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
 shared boolean not null default false,
 kind text not null check(kind in ('Property','Investment','Liability')),
 name text not null check(length(trim(name)) between 1 and 100),
 class_name text not null default '',
 cost numeric(16,2) not null default 0 check(cost>=0),
 valuation numeric(16,2) not null check(valuation>=0),
 valued_on date not null default current_date,
 tenant text not null default '',
 rent numeric(16,2) not null default 0 check(rent>=0),
 due_day smallint not null default 1 check(due_day between 1 and 31),
 deposit numeric(16,2) not null default 0 check(deposit>=0),
 lease_start date,lease_end date,agreement text not null default '',
 check(lease_start is null or lease_end is null or lease_end>=lease_start),
 unique(owner,kind,name)
);
alter table public.finance_readers enable row level security;
alter table public.finance_assets enable row level security;
revoke all on public.finance_assets,public.finance_readers from public,anon,authenticated;
grant select,insert,delete on public.finance_readers to authenticated;
grant select,insert,update,delete on public.finance_assets to authenticated;
create policy manage_readers on public.finance_readers for all to authenticated
 using(owner=(select auth.uid())) with check(owner=(select auth.uid()));
create policy own_assets on public.finance_assets for all to authenticated
 using(owner=(select auth.uid())) with check(owner=(select auth.uid()));
-- The owner grants access. A recipient may only read the relationship.
create policy see_incoming on public.finance_readers for select to authenticated using(reader=(select auth.uid()));
create policy read_family_assets on public.finance_assets for select to authenticated
 using(shared and owner in (select r.owner from public.finance_readers r where r.reader=(select auth.uid())));
create policy read_family_plans on public.finance_plans for select to authenticated
 using(shared and owner in (select r.owner from public.finance_readers r where r.reader=(select auth.uid())));
commit;
