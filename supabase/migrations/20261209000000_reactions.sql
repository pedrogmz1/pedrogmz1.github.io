-- Reacciones anónimas del blog ("me interesa", "buena alianza", "discrepo").
-- La tabla no se puede leer ni escribir directamente desde la web: solo a través de las dos
-- funciones de abajo, que validan lo que llega. Nada de datos personales: el visitante es un
-- identificador aleatorio que genera el navegador.

create table if not exists public.reactions (
  target     text        not null check (target ~ '^(idea|article):[a-z0-9-]{1,120}$'),
  kind       text        not null check (kind in ('interest', 'good', 'disagree')),
  visitor    uuid        not null,
  created_at timestamptz not null default now(),
  primary key (target, kind, visitor)
);

alter table public.reactions enable row level security;
-- Sin políticas: ni anon ni authenticated pueden tocar la tabla directamente.
revoke all on public.reactions from anon, authenticated;

-- Recuentos de varias fichas a la vez, y si este visitante ya reaccionó.
create or replace function public.reaction_counts(p_targets text[], p_visitor uuid)
returns table (target text, kind text, n bigint, mine boolean)
language sql
stable
security definer
set search_path = public
as $$
  select r.target, r.kind, count(*) as n, bool_or(r.visitor = p_visitor) as mine
  from public.reactions r
  where r.target = any (p_targets[1:50])
  group by r.target, r.kind;
$$;

-- Pone o quita una reacción y devuelve los recuentos de esa ficha.
create or replace function public.toggle_reaction(p_target text, p_kind text, p_visitor uuid)
returns table (target text, kind text, n bigint, mine boolean)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  if p_target !~ '^(idea|article):[a-z0-9-]{1,120}$' or p_kind not in ('interest', 'good', 'disagree') or p_visitor is null then
    raise exception 'invalid reaction';
  end if;

  delete from public.reactions r where r.target = p_target and r.kind = p_kind and r.visitor = p_visitor;
  if not found then
    insert into public.reactions (target, kind, visitor) values (p_target, p_kind, p_visitor);
  end if;

  return query select * from public.reaction_counts(array[p_target], p_visitor);
end;
$$;

revoke all on function public.reaction_counts(text[], uuid) from public;
revoke all on function public.toggle_reaction(text, text, uuid) from public;
grant execute on function public.reaction_counts(text[], uuid) to anon, authenticated;
grant execute on function public.toggle_reaction(text, text, uuid) to anon, authenticated;
