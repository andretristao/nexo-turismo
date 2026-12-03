// Recebe o aviso de pagamento do Asaas e dá baixa automática na cobrança (item 11).
// No Asaas: Integrações > Webhooks > URL desta função, token = ASAAS_WEBHOOK_TOKEN.
// Deploy com --no-verify-jwt (o Asaas não envia JWT do Supabase).
import { createClient } from 'npm:@supabase/supabase-js@2.45.4'

Deno.serve(async req => {
  if (req.headers.get('asaas-access-token') !== Deno.env.get('ASAAS_WEBHOOK_TOKEN'))
    return new Response('forbidden', { status: 403 })
  const ev = await req.json()
  if (['PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED'].includes(ev.event) && ev.payment?.externalReference) {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { error } = await admin.rpc('baixar_cobranca', { p_cobranca: ev.payment.externalReference, p_gateway_id: ev.payment.id })
    if (error) return new Response(error.message, { status: 500 })
  }
  return new Response('ok')
})
