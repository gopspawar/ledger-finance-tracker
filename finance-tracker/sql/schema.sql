-- ============================================================
-- Ledger — Supabase schema
-- Run this once in your Supabase project's SQL Editor
-- (Project → SQL Editor → New query → paste → Run)
-- ============================================================

-- 1. PROFILES ---------------------------------------------------
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  full_name text,
  currency text default 'INR',
  theme_preference text default 'dark',
  monthly_budget numeric default 0,
  created_at timestamptz default now()
);

alter table public.profiles enable row level security;

create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id);

create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

-- Auto-create a profile row whenever a new user signs up
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, new.raw_user_meta_data->>'full_name');
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. CATEGORIES ---------------------------------------------------
create table if not exists public.categories (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users on delete cascade not null,
  name text not null,
  type text not null check (type in ('income', 'expense')),
  color text default '#1F7A4C',
  icon text default '💰',
  created_at timestamptz default now()
);

alter table public.categories enable row level security;

create policy "Users can manage own categories"
  on public.categories for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 3. TRANSACTIONS ---------------------------------------------------
create table if not exists public.transactions (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users on delete cascade not null,
  category_id uuid references public.categories on delete set null,
  type text not null check (type in ('income', 'expense')),
  amount numeric(12,2) not null check (amount > 0),
  note text,
  txn_date date not null default current_date,
  created_at timestamptz default now()
);

alter table public.transactions enable row level security;

create policy "Users can manage own transactions"
  on public.transactions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index if not exists transactions_user_date_idx
  on public.transactions (user_id, txn_date desc);

-- 4. BUDGETS (per category, per month) ---------------------------------------------------
create table if not exists public.budgets (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users on delete cascade not null,
  category_id uuid references public.categories on delete cascade,
  month int not null check (month between 1 and 12),
  year int not null,
  limit_amount numeric(12,2) not null default 0,
  created_at timestamptz default now(),
  unique (user_id, category_id, month, year)
);

alter table public.budgets enable row level security;

create policy "Users can manage own budgets"
  on public.budgets for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 5. SEED DEFAULT CATEGORIES (optional helper function) ---------------------
-- Call this once after a user's first login to give them starter categories.
create or replace function public.seed_default_categories(uid uuid)
returns void as $$
begin
  insert into public.categories (user_id, name, type, color, icon) values
    (uid, 'Salary',        'income',  '#1F7A4C', '💼'),
    (uid, 'Freelance',     'income',  '#2E8B57', '🧾'),
    (uid, 'Investments',   'income',  '#3C9D5A', '📈'),
    (uid, 'Food',          'expense', '#C0392B', '🍽️'),
    (uid, 'Transport',     'expense', '#B7472A', '🚌'),
    (uid, 'Rent',          'expense', '#A8321F', '🏠'),
    (uid, 'Utilities',     'expense', '#9C3D3D', '💡'),
    (uid, 'Entertainment', 'expense', '#B0472F', '🎬'),
    (uid, 'Shopping',      'expense', '#C24E3A', '🛍️'),
    (uid, 'Healthcare',    'expense', '#A83E3E', '⚕️'),
    (uid, 'Other',         'expense', '#8A4A3A', '🏷️')
  on conflict do nothing;
end;
$$ language plpgsql security definer;
