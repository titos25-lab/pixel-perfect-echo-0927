# AGAPE

AGAPE é uma plataforma de relacionamentos cristãos com funcionalidades de rede social, destinada a adultos solteiros de todas as denominações cristãs.

## Funcionalidades no código
- Registo e autenticação por email, com idade mínima de 18 anos.
- Perfis pessoais e cristãos, localização, denominação, profissão e área de serviço.
- Descoberta de membros e filtros por cidade e objectivo.
- Pedidos de conversa que o destinatário pode aceitar ou recusar.
- Mensagens privadas apenas depois da aceitação.
- Feed com publicações, gostos e comentários.
- Check-in bilateral após 14 dias de conexão.
- Convites para associar perfis de casal em Nossa Jornada.
- Denúncias, bloqueios e painel administrativo.
- Moderação automática de texto e verificação de fotografias de perfil por IA, através de funções Supabase.

## Stack
React 19, TypeScript, TanStack Start/Router, Tailwind CSS, Supabase Auth/Postgres/Storage e Row Level Security.

## Configuração obrigatória do Supabase

A aplicação não consegue iniciar a autenticação, recuperar palavras-passe ou carregar dados sem as credenciais públicas do projecto Supabase.

### Lovable Cloud
1. Abre o projecto Ágape no Lovable.
2. Abre **Settings / Integrations** (ou **Cloud**) e liga o projecto Supabase correcto.
3. Confirma que o ambiente disponibiliza estas variáveis ao build da aplicação:
   - `VITE_SUPABASE_URL` — URL HTTPS do projecto Supabase.
   - `VITE_SUPABASE_PUBLISHABLE_KEY` — chave pública publishable/anon do mesmo projecto.
4. Guarda as alterações e faz um novo build/deploy.

Não coloques uma service-role key no frontend, no GitHub ou em variáveis `VITE_*`. A chave publishable/anon é a única chave apropriada para o cliente web. Não inventes valores: ambos têm de pertencer ao mesmo projecto Supabase.

### Desenvolvimento local
Copia `.env.example` para `.env.local` e preenche os valores reais obtidos em **Supabase → Project Settings → API**. Nunca faças commit do ficheiro `.env.local`.

### Recuperação de palavra-passe
No painel Supabase, em **Authentication → URL Configuration**:
- Define o URL público/deploy do Ágape como **Site URL**.
- Adiciona `https://TEU-DOMINIO/reset-password` aos **Redirect URLs** (e o endereço local `http://localhost:3000/reset-password` para desenvolvimento, se aplicável).
- Confirma que o fornecedor de email está activo e que o SMTP/email template de recuperação está configurado.

O fluxo de recuperação do código chama `resetPasswordForEmail()` e redirecciona para `/reset-password`. O envio real só pode funcionar depois de a ligação ao Supabase e o serviço de email estarem configurados. O repositório não contém nem deve conter as credenciais privadas do projecto.

## Activação das funcionalidades sociais no Supabase

As migrações em `drizzle/migrations` e `supabase/migrations` têm finalidades diferentes. `bunx drizzle-kit migrate` aplica o esquema principal; não aplica automaticamente os ficheiros SQL adicionais de `supabase/migrations`.

Depois de o esquema principal existir, aplica os ficheiros de `supabase/migrations` no SQL Editor do projecto Supabase, pela ordem do nome:

1. `20261129000100_post_reactions.sql`
2. `20261129000200_prayer_requests.sql`
3. `20261129000300_message_read_receipts.sql`
4. `20261129000400_stories.sql`
5. `20261129000500_community_notifications_and_verification.sql`
6. `20261129000600_social_notifications_verification_chat_media.sql`
7. `20261205000100_story_music_presence_church.sql`
8. `20261205000200_chat_media_and_calls.sql`
9. `20261205000300_one_time_chat_media.sql`

As migrações mais recentes criam também a tabela e a notificação de Super Likes, activam as notificações em tempo real, permitem actualizações automáticas dos Stories e acrescentam mensagens multimédia de visualização única. Sem aplicar estas migrações, funcionalidades como Stories, reacções, Super Likes, notificações e anexos no chat podem apresentar erros de tabela, bucket ou permissões.

## Activação das funções Supabase

Configura o segredo `OPENAI_API_KEY` no projecto Supabase e publica as funções:
```bash
supabase secrets set OPENAI_API_KEY=...
supabase functions deploy moderate-content --project-ref yqhwkmmvbajxehlbaasd
supabase functions deploy verify-profile-photo --project-ref yqhwkmmvbajxehlbaasd
```
A função de moderação é chamada antes de publicar posts, comentários e enviar mensagens. Se a função ou a chave não estiver disponível, o conteúdo não é enviado. A função de fotografias rejeita imagens que não mostrem um rosto claramente visível, bem como imagens inadequadas. A revisão automática pode errar e não constitui verificação de identidade nem prova de idade.

## Privacidade
O conteúdo de publicações, comentários e mensagens submetido à moderação é enviado ao fornecedor de moderação por IA para análise. Esta utilização deve estar descrita na política de privacidade e nos termos da plataforma. A política pública de privacidade está disponível em /privacidade. A igreja frequentada é um campo obrigatório na conclusão do perfil. Os Stories permitem pesquisar e pré-escutar amostras musicais do catálogo Apple/iTunes; a disponibilidade de faixas depende do catálogo regional e os previews têm duração limitada. O chat usa Supabase Realtime para sinalização WebRTC de chamadas de áudio e vídeo; para ligações estáveis em redes com NAT/firewalls restritivos, configura também um serviço TURN. O chat requer as migrações `20261205000200_chat_media_and_calls.sql` e `20261205000300_one_time_chat_media.sql` para políticas de mensagens, bucket privado de anexos, publicação Realtime e abertura única de fotografias/áudios. Para chamadas em redes restritivas, define `VITE_TURN_URL`, `VITE_TURN_USERNAME` e `VITE_TURN_CREDENTIAL` nas variáveis de ambiente do frontend com credenciais de um fornecedor TURN. As chamadas sem TURN dependem da conectividade directa entre os dispositivos.
