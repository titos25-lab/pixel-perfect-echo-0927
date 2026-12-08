-- Objectivos pessoais e espirituais escolhidos pelos membros do ÁGAPE.
alter table public.member_profiles
  add column if not exists purpose_goals text[] not null default '{}'::text[];

comment on column public.member_profiles.purpose_goals is
  'Objectivos que o membro procura na comunidade ÁGAPE; múltipla escolha.';

create index if not exists member_profiles_purpose_goals_gin
  on public.member_profiles using gin (purpose_goals);

-- Recuperar as escolhas guardadas no metadata dos registos já existentes.
update public.member_profiles as p
set purpose_goals = coalesce(
  (select array_agg(value) from jsonb_array_elements_text(
    coalesce(u.raw_user_meta_data -> 'purpose_goals', '[]'::jsonb)
  ) as value),
  '{}'::text[]
)
from auth.users as u
where u.id = p.user_id
  and coalesce(array_length(p.purpose_goals, 1), 0) = 0
  and jsonb_typeof(u.raw_user_meta_data -> 'purpose_goals') = 'array';
