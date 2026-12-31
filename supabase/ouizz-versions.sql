-- Synchro sûre + historique des versions (31/12/2026).
-- À passer après ouizz-cloud.sql. Une version = le « updatedAt » du quiz (sert d'identité, jamais de comparaison « plus récent »).
-- Règle : on n'écrase une version en ligne que si l'appareil dit être parti d'elle (« base »). Sinon : refus, rien n'est écrit.

alter table public.ouizz_quizzes add column if not exists device text not null default '';
-- lz4 : bien plus rapide que pglz sur des quiz de plusieurs Mo pleins d'images (les envois dépassaient 3 s)
alter table public.ouizz_quizzes alter column data set compression lz4;

create table if not exists public.ouizz_versions (
  owner text not null,
  id text not null,
  version bigint not null,              -- updated_at de cette version
  title text not null default '',
  questions int not null default 0,
  data jsonb not null,
  bytes int not null default 0,
  device text not null default '',      -- appareil qui avait écrit cette version
  reason text not null default 'remplacee',  -- remplacee | supprimee | ecartee (vieille copie d'un appareil)
  saved_at timestamptz not null default now(),
  primary key (owner, id, version)
);
alter table public.ouizz_versions alter column data set compression lz4;
create index if not exists ouizz_versions_owner_date on public.ouizz_versions (owner, saved_at desc);
alter table public.ouizz_versions enable row level security;
revoke all on public.ouizz_versions from anon, authenticated;

create or replace function public.ouizz_nb(quiz jsonb) returns int
language sql immutable set search_path = public as $$
  select case when jsonb_typeof(quiz->'questions') = 'array' then jsonb_array_length(quiz->'questions') else 0 end;
$$;

-- Ménage : après 24 h, on garde par jour la dernière version et celle qui avait le plus de questions ;
-- 40 versions au plus par quiz ; 120 Mo au plus en tout, mais toujours les 3 dernières de chaque quiz ;
-- 90 jours pour les quiz supprimés.
create or replace function public.ouizz_menage(o text)
returns void
language sql set search_path = public as $$
  delete from public.ouizz_versions v using (
    select w.id, w.version, w.saved_at,
      row_number() over (partition by w.id order by w.saved_at desc, w.version desc) as rang,
      row_number() over (partition by w.id, date_trunc('day', w.saved_at) order by w.saved_at desc, w.version desc) as rang_jour,
      row_number() over (partition by w.id, date_trunc('day', w.saved_at) order by w.questions desc, w.saved_at desc, w.version desc) as rang_max,
      sum(w.bytes) over (order by w.saved_at desc, w.version desc, w.id) as cumul
    from public.ouizz_versions w where w.owner = o
  ) r
  where v.owner = o and v.id = r.id and v.version = r.version and (
    (r.rang > 3 and (r.rang > 40 or r.cumul > 120000000
      or (r.rang_jour > 1 and r.rang_max > 1 and r.saved_at < now() - interval '24 hours')))
    or (r.saved_at < now() - interval '90 days'
      and exists (select 1 from public.ouizz_quizzes q where q.owner = o and q.id = r.id and q.deleted))
  );
$$;

-- Range la version en ligne actuelle dans l'historique.
create or replace function public.ouizz_archive(o text, qid text, why text)
returns void
language plpgsql set search_path = public as $$
begin
  insert into public.ouizz_versions (owner, id, version, title, questions, data, bytes, device, reason)
  select q.owner, q.id, q.updated_at, q.title, public.ouizz_nb(q.data), q.data, pg_column_size(q.data), q.device, why
  from public.ouizz_quizzes q where q.owner = o and q.id = qid and not q.deleted
  on conflict (owner, id, version) do update set reason = excluded.reason, saved_at = now();
  perform public.ouizz_menage(o);
end $$;

-- Garde dans l'historique la vieille copie d'un appareil, avant qu'il ne la remplace par la version en ligne.
create or replace function public.ouizz_aside(secret text, quiz jsonb, device text default '')
returns void
language plpgsql security definer set search_path = public, extensions set statement_timeout = '40s' as $$
declare
  o text := public.ouizz_owner(secret);
  qid text := quiz->>'id';
begin
  if octet_length(quiz::text) > 20000000 then raise exception 'quiz trop volumineux (20 Mo max)'; end if;
  perform pg_advisory_xact_lock(hashtextextended(o, 0));
  if not exists (select 1 from public.ouizz_quizzes q where q.owner = o and q.id = qid) then return; end if;
  insert into public.ouizz_versions (owner, id, version, title, questions, data, bytes, device, reason)
  values (o, qid, (quiz->>'updatedAt')::bigint, coalesce(quiz->>'title', ''), public.ouizz_nb(quiz), quiz, octet_length(quiz::text), left(coalesce(device, ''), 40), 'ecartee')
  on conflict (owner, id, version) do nothing;
  perform public.ouizz_menage(o);
end $$;

-- Enregistre un quiz. base = version en ligne dont part cet appareil (null = il n'en connaît pas).
-- Renvoie {ok, version} ou {ok:false, version, deleted} : la version en ligne n'est pas celle dont on est parti.
create or replace function public.ouizz_save(secret text, quiz jsonb, base bigint default null, device text default '', keep boolean default false)
returns jsonb
language plpgsql security definer set search_path = public, extensions set statement_timeout = '40s' as $$
declare
  o text := public.ouizz_owner(secret);
  qid text := quiz->>'id';
  upd bigint := (quiz->>'updatedAt')::bigint;
  dev text := left(coalesce(device, ''), 40);
  cur public.ouizz_quizzes%rowtype;
begin
  if qid is null or length(qid) > 64 or upd is null then raise exception 'quiz sans identifiant'; end if;
  if octet_length(quiz::text) > 20000000 then raise exception 'quiz trop volumineux (20 Mo max)'; end if;
  perform pg_advisory_xact_lock(hashtextextended(o, 0));
  select * into cur from public.ouizz_quizzes q where q.owner = o and q.id = qid;

  if not found then
    if (select count(*) from public.ouizz_quizzes q where q.owner = o) >= 1000 then raise exception 'trop de quiz (1000 max)'; end if;
    insert into public.ouizz_quizzes (owner, id, title, data, updated_at, deleted, device)
    values (o, qid, coalesce(quiz->>'title', ''), quiz, upd, false, dev);
    return jsonb_build_object('ok', true, 'version', upd);
  end if;

  -- même envoi reçu deux fois (la réponse s'était perdue)
  if cur.updated_at = upd and not cur.deleted then return jsonb_build_object('ok', true, 'version', upd); end if;

  if cur.updated_at is distinct from base then
    if not cur.deleted and (cur.data - 'updatedAt') = (quiz - 'updatedAt') then
      return jsonb_build_object('ok', true, 'version', cur.updated_at);
    end if;
    return jsonb_build_object('ok', false, 'version', cur.updated_at, 'deleted', cur.deleted);
  end if;

  -- on garde l'ancienne version : fin d'une séance de travail, toutes les 10 min pendant une séance,
  -- changement d'appareil, question en moins, ou demande expresse (restauration)
  if not cur.deleted and (
    keep or cur.device is distinct from dev
    or upd - cur.updated_at > 600000
    or public.ouizz_nb(quiz) < public.ouizz_nb(cur.data)
    or not exists (select 1 from public.ouizz_versions v where v.owner = o and v.id = qid and v.saved_at > now() - interval '10 minutes')
  ) then
    perform public.ouizz_archive(o, qid, 'remplacee');
  end if;

  update public.ouizz_quizzes q
    set title = coalesce(quiz->>'title', ''), data = quiz, updated_at = upd, deleted = false, device = dev
    where q.owner = o and q.id = qid;
  return jsonb_build_object('ok', true, 'version', upd);
end $$;

-- Supprime un quiz (seulement la version que l'appareil connaît) ; il reste dans l'historique.
create or replace function public.ouizz_remove(secret text, quiz_id text, at bigint, base bigint default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions set statement_timeout = '40s' as $$
declare
  o text := public.ouizz_owner(secret);
  cur public.ouizz_quizzes%rowtype;
begin
  perform pg_advisory_xact_lock(hashtextextended(o, 0));
  select * into cur from public.ouizz_quizzes q where q.owner = o and q.id = quiz_id;
  if not found or cur.deleted then return jsonb_build_object('ok', true); end if;
  if cur.updated_at is distinct from base then return jsonb_build_object('ok', false, 'version', cur.updated_at); end if;
  perform public.ouizz_archive(o, quiz_id, 'supprimee');
  update public.ouizz_quizzes q set data = '{}'::jsonb, deleted = true, updated_at = greatest(at, cur.updated_at + 1)
    where q.owner = o and q.id = quiz_id;
  return jsonb_build_object('ok', true);
end $$;

-- Liste des anciennes versions (d'un quiz, ou de tous).
create or replace function public.ouizz_history(secret text, quiz_id text default null)
returns table (id text, version bigint, title text, questions int, device text, reason text, saved_at timestamptz)
language sql security definer set search_path = public, extensions as $$
  select v.id, v.version, v.title, v.questions, v.device, v.reason, v.saved_at from public.ouizz_versions v
  where v.owner = public.ouizz_owner(secret) and (quiz_id is null or v.id = quiz_id)
  order by v.saved_at desc, v.version desc;
$$;

create or replace function public.ouizz_history_get(secret text, quiz_id text, ver bigint)
returns jsonb
language sql security definer set search_path = public, extensions set statement_timeout = '40s' as $$
  select v.data from public.ouizz_versions v
  where v.owner = public.ouizz_owner(secret) and v.id = quiz_id and v.version = ver;
$$;

-- le numéro de version du contenu suit toujours celui de la table
create or replace function public.ouizz_get(secret text, ids text[])
returns setof jsonb
language sql security definer set search_path = public, extensions set statement_timeout = '40s' as $$
  select q.data || jsonb_build_object('updatedAt', q.updated_at) from public.ouizz_quizzes q
  where q.owner = public.ouizz_owner(secret) and q.id = any(ids) and not q.deleted;
$$;

revoke all on function public.ouizz_nb(jsonb) from public, anon, authenticated;
revoke all on function public.ouizz_menage(text) from public, anon, authenticated;
revoke all on function public.ouizz_archive(text, text, text) from public, anon, authenticated;
revoke all on function public.ouizz_aside(text, jsonb, text) from public;
revoke all on function public.ouizz_save(text, jsonb, bigint, text, boolean) from public;
revoke all on function public.ouizz_remove(text, text, bigint, bigint) from public;
revoke all on function public.ouizz_history(text, text) from public;
revoke all on function public.ouizz_history_get(text, text, bigint) from public;
grant execute on function public.ouizz_save(text, jsonb, bigint, text, boolean) to anon, authenticated;
grant execute on function public.ouizz_aside(text, jsonb, text) to anon, authenticated;
grant execute on function public.ouizz_remove(text, text, bigint, bigint) to anon, authenticated;
grant execute on function public.ouizz_history(text, text) to anon, authenticated;
grant execute on function public.ouizz_history_get(text, text, bigint) to anon, authenticated;
