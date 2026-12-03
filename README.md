# NEXO Turismo

Sistema de ordenamento e gestão do turismo municipal: visitantes, vouchers com QR Code, cálculo e arrecadação da taxa turística (Pix/boleto com baixa automática), hospedagens e operadoras, controle de acesso aos atrativos, relatórios e auditoria (LGPD).

Stack: React + TypeScript (Vite), Supabase (Postgres, RLS, Auth, Edge Functions), Asaas (Pix/boleto), Cloudflare Pages.

## Configuração

1. **Supabase**: crie um projeto (região São Paulo) e rode no SQL Editor, nesta ordem:
   `supabase/migrations/01-schema.sql`, `supabase/migrations/02-chamados.sql` e, para demonstração, `supabase/03-dados-demo.sql`.
2. **Primeiro usuário**: em Authentication > Users, crie o usuário e depois rode
   `update perfis set papel = 'admin' where id = (select id from auth.users where email = 'SEU@EMAIL');`
3. **Edge Functions** (Supabase CLI):
   ```
   supabase functions deploy cobranca-pix
   supabase functions deploy asaas-webhook --no-verify-jwt
   supabase secrets set ASAAS_API_KEY=... ASAAS_URL=https://sandbox.asaas.com/api/v3 ASAAS_CUSTOMER_ID=cus_... ASAAS_WEBHOOK_TOKEN=...
   ```
   No Asaas: Integrações > Webhooks, URL `https://<projeto>.supabase.co/functions/v1/asaas-webhook`, eventos de cobrança, token igual a `ASAAS_WEBHOOK_TOKEN`.
4. **Cloudflare Pages**: conecte este repositório. Build `npm run build`, saída `dist`, variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.

## Perfis
- **Administrador**: tudo, inclusive usuários e auditoria.
- **Secretaria**: gestão de cadastros, taxa, vouchers e relatórios.
- **Hospedagem/operadora**: cadastra os próprios visitantes e emite vouchers deles.
- **Fiscal**: valida vouchers nos pontos de controle pelo celular.
