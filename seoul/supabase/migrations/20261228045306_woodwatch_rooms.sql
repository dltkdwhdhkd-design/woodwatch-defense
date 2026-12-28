-- Private, short-lived game snapshots. Only the Edge Function connects here.
create schema woodwatch;
revoke all on schema woodwatch from public, anon, authenticated;
create table woodwatch.rooms (
  code text not null check (code ~ '^S[A-Z2-9]{5}$'),
  team smallint not null check (team between 0 and 12),
  version integer not null default 1,
  touched bigint not null,
  data text not null,
  primary key (code, team)
) with (fillfactor=75, autovacuum_vacuum_threshold=200);
alter table woodwatch.rooms enable row level security;
revoke all on woodwatch.rooms from public, anon, authenticated;
