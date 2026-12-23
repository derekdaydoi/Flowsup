-- Mỗi tài khoản một cuốn sổ. version chống ghi đè khi mở trên hai máy.
create table public.books (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) < 1000000),
  version integer not null default 1,
  updated_at timestamptz not null default now()
);
-- Bản lưu trước lần sửa đầu tiên của mỗi ngày, giữ 60 ngày.
create table public.book_history (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  data jsonb not null,
  primary key (user_id, day)
);

alter table public.books enable row level security;
alter table public.book_history enable row level security;
revoke all on public.books, public.book_history from anon, authenticated;
grant select, insert, update (data) on public.books to authenticated;
grant select on public.book_history to authenticated;

create policy "owner reads" on public.books for select to authenticated using ((select auth.uid()) = user_id);
create policy "owner creates" on public.books for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "owner edits" on public.books for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "owner reads history" on public.book_history for select to authenticated using ((select auth.uid()) = user_id);

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create function private.keep_history() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.book_history (user_id, data) values (old.user_id, old.data) on conflict do nothing;
  delete from public.book_history where user_id = old.user_id and day < current_date - 60;
  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end $$;
revoke all on function private.keep_history() from public, anon, authenticated;
create trigger books_history before update on public.books for each row execute function private.keep_history();
