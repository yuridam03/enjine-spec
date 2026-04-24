create table if not exists public.legacy_import_runs (
  id text primary key,
  source_label text not null,
  source_path text not null,
  include_root_kinds text[] not null default '{}',
  total_records integer not null default 0,
  summary jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default timezone('utc', now()),
  completed_at timestamptz
);

create table if not exists public.legacy_entities (
  id text primary key,
  import_run_id text references public.legacy_import_runs(id) on delete set null,
  classification text not null check (classification in ('core_migration', 'archive_only')),
  root_kind text not null,
  root_id text not null,
  entity_kind text not null,
  entity_id text not null,
  path text not null,
  path_segments jsonb not null,
  depth integer not null check (depth > 0),
  is_root boolean not null default false,
  source_shard text,
  source_offset bigint,
  payload jsonb not null,
  title text,
  display_name text,
  status text,
  current_entity_type text,
  current_entity_id text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists legacy_entities_path_key on public.legacy_entities(path);
create index if not exists legacy_entities_root_kind_idx on public.legacy_entities(root_kind);
create index if not exists legacy_entities_entity_kind_idx on public.legacy_entities(entity_kind);
create index if not exists legacy_entities_classification_idx on public.legacy_entities(classification);
create index if not exists legacy_entities_current_link_idx
  on public.legacy_entities(current_entity_type, current_entity_id);
create index if not exists legacy_entities_import_run_idx on public.legacy_entities(import_run_id);
create index if not exists legacy_entities_root_id_idx on public.legacy_entities(root_kind, root_id);
create index if not exists legacy_entities_is_root_idx on public.legacy_entities(is_root);

alter table public.legacy_import_runs enable row level security;
alter table public.legacy_entities enable row level security;
