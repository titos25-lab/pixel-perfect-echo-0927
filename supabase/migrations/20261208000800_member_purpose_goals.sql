-- Objectivos pessoais e espirituais escolhidos pelos membros do ÁGAPE.
alter table public.member_profiles
  add column if not exists purpose_goals text[] not null default '{}'::text[];

comment on column public.member_profiles.purpose_goals is
  'Objectivos que o membro procura na comunidade ÁGAPE; múltipla escolha.';

create index if not exists member_profiles_purpose_goals_gin
  on public.member_profiles using gin (purpose_goals);
