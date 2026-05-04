create extension if not exists "uuid-ossp";

create table workspaces (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  slug text not null unique,
  logo_url text,
  primary_color text not null default '#0f766e',
  secondary_color text not null default '#e11d48',
  created_at timestamptz not null default now()
);

create table mandate_periods (
  id uuid primary key default uuid_generate_v4(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name text not null,
  starts_on date not null,
  ends_on date not null,
  check (starts_on < ends_on)
);

create table parties (
  id uuid primary key default uuid_generate_v4(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name text not null,
  short_name text not null,
  color text not null,
  unique (workspace_id, short_name)
);

create table members (
  id uuid primary key default uuid_generate_v4(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  mandate_period_id uuid not null references mandate_periods(id) on delete cascade,
  party_id uuid not null references parties(id),
  first_name text not null,
  last_name text not null,
  role text not null check (role in ('chairperson', 'member', 'substitute')),
  seat_number int,
  is_active boolean not null default true
);

create table meetings (
  id uuid primary key default uuid_generate_v4(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  mandate_period_id uuid not null references mandate_periods(id),
  title text not null,
  meeting_date date not null,
  created_at timestamptz not null default now()
);

create table agenda_items (
  id uuid primary key default uuid_generate_v4(),
  meeting_id uuid not null references meetings(id) on delete cascade,
  paragraph_number text not null,
  title text not null,
  sort_order int not null,
  unique (meeting_id, sort_order)
);

create table meeting_seats (
  id uuid primary key default uuid_generate_v4(),
  meeting_id uuid not null references meetings(id) on delete cascade,
  seat_number int not null,
  regular_member_id uuid not null references members(id),
  current_member_id uuid not null references members(id),
  replaced_by_member_id uuid references members(id),
  unique (meeting_id, seat_number)
);

create table votes (
  id uuid primary key default uuid_generate_v4(),
  meeting_id uuid not null references meetings(id) on delete cascade,
  agenda_item_id uuid references agenda_items(id),
  title text not null,
  status text not null default 'draft' check (status in ('draft', 'open', 'closed', 'published')),
  created_at timestamptz not null default now()
);

create table vote_entries (
  id uuid primary key default uuid_generate_v4(),
  vote_id uuid not null references votes(id) on delete cascade,
  member_id uuid not null references members(id),
  party_id uuid not null references parties(id),
  vote text not null check (vote in ('yes', 'no', 'abstain', 'absent')),
  created_at timestamptz not null default now(),
  unique (vote_id, member_id)
);

create table graphics_events (
  id uuid primary key default uuid_generate_v4(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  meeting_id uuid references meetings(id) on delete set null,
  event_type text not null,
  payload jsonb not null,
  created_at timestamptz not null default now()
);
