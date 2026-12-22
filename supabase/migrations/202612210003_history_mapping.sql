begin;
alter table public.transactions
 add column finance_class text check(finance_class in
 ('Income','Expense','Rent','Property cost','Property purchase','Investment','Card settlement','Loan payment','Transfer','Advance')),
 add column mapping_batch uuid;

create table public.finance_mapping_batches(
 id uuid primary key default gen_random_uuid(),
 owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 changes jsonb not null check(jsonb_typeof(changes)='array' and jsonb_array_length(changes) between 1 and 100),
 entry_count int generated always as (jsonb_array_length(changes)) stored
);
create index finance_mapping_owner on public.finance_mapping_batches(owner,created_at desc);
alter table public.finance_mapping_batches enable row level security;
revoke all on public.finance_mapping_batches from public,anon,authenticated;
grant select,insert,delete on public.finance_mapping_batches to authenticated;
create policy own_history_batches on public.finance_mapping_batches for all to authenticated
 using(owner=(select auth.uid())) with check(owner=(select auth.uid()));

-- One transaction per batch. All reads and writes use the caller's existing ledger permissions.
create function public.review_finance_history(items jsonb default null, undo_id uuid default null)
returns uuid language plpgsql security invoker set search_path='' as $$
declare
 b uuid:=coalesce(undo_id,gen_random_uuid());
 rec public.transactions%rowtype;
 item jsonb;
 changes jsonb:='[]';
 target text;
 tag text;
 asset text;
begin
 if auth.uid() is null or (items is null)=(undo_id is null) then raise exception 'Invalid request'; end if;
 if undo_id is not null then
   select f.changes into strict items from public.finance_mapping_batches f where f.id=b and f.owner=auth.uid();
 end if;
 if jsonb_typeof(items)<>'array' or jsonb_array_length(items) not between 1 and 100 then raise exception 'Invalid batch size'; end if;
 for item in select value from jsonb_array_elements(items) order by value->>'id' loop
   select * into strict rec from public.transactions t where t.id::text=item->>'id' for update;
   if undo_id is null then
     if not (item ?& array['category','type','date','amount','notes','person','before','asset_kind','asset_name','prior_batch']) or
        rec.amount::numeric is distinct from (item->>'amount')::numeric or
        left(to_jsonb(rec)->>'date',10) is distinct from left(item->>'date',10) or
        rec.category::text is distinct from item->>'category' or rec.type::text is distinct from item->>'type' or
        rec.notes::text is distinct from item->>'notes' or rec.person::text is distinct from item->>'person' or
        rec.finance_class is distinct from item->>'before' or rec.asset_kind is distinct from item->>'asset_kind' or
        rec.asset_name is distinct from item->>'asset_name' or rec.mapping_batch::text is distinct from item->>'prior_batch'
     then raise exception 'Ledger changed'; end if;
     target:=item->>'classification';
     if target is null or (target in ('Rent','Income') and rec.type<>'income')
       or (target in ('Expense','Property cost','Property purchase','Card settlement','Loan payment') and rec.type<>'expense')
       then raise exception 'Invalid direction'; end if;
     tag:=case when target in ('Rent','Property cost','Property purchase') then 'Property' when target='Investment' then 'Investment' end;
     asset:=null;
     if tag is not null then
       select a.name into strict asset from public.finance_assets a
       where a.owner=auth.uid() and a.kind=tag and a.id=(item->>'asset_id')::uuid;
     end if;
     changes:=changes||jsonb_build_array(jsonb_build_object('id',rec.id::text,'old_class',rec.finance_class,
       'old_kind',rec.asset_kind,'old_name',rec.asset_name,'old_batch',rec.mapping_batch,
       'new_class',target,'new_kind',tag,'new_name',asset));
     update public.transactions set finance_class=target,asset_kind=tag,asset_name=asset,mapping_batch=b where id=rec.id;
   else
     if rec.mapping_batch is distinct from b or rec.finance_class is distinct from item->>'new_class'
       or rec.asset_kind is distinct from item->>'new_kind' or rec.asset_name is distinct from item->>'new_name'
       then raise exception 'Mapping changed'; end if;
     update public.transactions set finance_class=item->>'old_class',asset_kind=item->>'old_kind',
       asset_name=item->>'old_name',mapping_batch=(item->>'old_batch')::uuid where id=rec.id;
   end if;
   if not found then raise exception 'Update unavailable'; end if;
 end loop;
 if undo_id is null then
   insert into public.finance_mapping_batches(id,changes) values(b,changes);
 else
   delete from public.finance_mapping_batches where id=b and owner=auth.uid();
 end if;
 return b;
end $$;
revoke all on function public.review_finance_history(jsonb,uuid) from public,anon;
grant execute on function public.review_finance_history(jsonb,uuid) to authenticated;

-- Later edits cannot silently reuse a classification tied to a different purpose.
create function public.retire_finance_mapping() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if old.mapping_batch is not null and new.mapping_batch is not distinct from old.mapping_batch and
   (new.type,new.category,new.asset_kind,new.asset_name)
   is distinct from (old.type,old.category,old.asset_kind,old.asset_name) then
   new.finance_class:=null;
   new.mapping_batch:=null;
 end if;
 return new;
end $$;
create trigger retire_finance_mapping before update of type,category,asset_kind,asset_name
 on public.transactions for each row execute function public.retire_finance_mapping();
commit;
