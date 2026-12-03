// Gera cobrança Pix/boleto no Asaas para uma linha de `cobrancas` (item 11 do checklist).
// Secrets: ASAAS_API_KEY, ASAAS_URL (https://sandbox.asaas.com/api/v3 ou https://api.asaas.com/v3),
//          ASAAS_CUSTOMER_ID (opcional: id cus_... ou CPF/CNPJ do cliente padrão, usado quando o estabelecimento não tem CPF/CNPJ válido)
import { createClient } from 'npm:@supabase/supabase-js@2.45.4'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const ASAAS = Deno.env.get('ASAAS_URL') ?? 'https://sandbox.asaas.com/api/v3'
const asaas = (path: string, init: RequestInit = {}) =>
  fetch(ASAAS + path, { ...init, headers: { 'Content-Type': 'application/json', access_token: Deno.env.get('ASAAS_API_KEY')!, ...(init.headers ?? {}) } })
    .then(async r => { const j = await r.json(); if (!r.ok) throw new Error(JSON.stringify(j.errors ?? j)); return j })

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const { cobranca_id, codigo } = await req.json()
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const sel = '*, vouchers!inner(codigo, estabelecimentos(razao_social, cnpj, email))'
    let c: any, error: any
    if (codigo) {
      // Portal do Visitante: quem tem o código do voucher pode gerar o Pix dele
      ;({ data: c, error } = await admin.from('cobrancas').select(sel)
        .eq('vouchers.codigo', String(codigo).trim().toUpperCase()).eq('status', 'pendente').limit(1).maybeSingle())
    } else {
      // Uso interno: cliente com o JWT do usuário, só enxerga o que a RLS permite
      const user = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY') ?? req.headers.get('apikey')!,
        { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } })
      ;({ data: c, error } = await user.from('cobrancas').select(sel).eq('id', cobranca_id).single())
    }
    if (error || !c) throw new Error('cobrança não encontrada')
    if (c.status !== 'pendente') throw new Error('cobrança não está pendente')
    if (c.pix_copia_cola || c.link_pagamento) return new Response(JSON.stringify({ ok: true }), { headers: { ...cors, 'Content-Type': 'application/json' } })

    const est = c.vouchers?.estabelecimentos
    let customer = Deno.env.get('ASAAS_CUSTOMER_ID')
    const doc = est?.cnpj?.replace(/\D/g, '')
    if (doc) {
      try {
        const found = await asaas(`/customers?cpfCnpj=${doc}`)
        customer = found.data?.[0]?.id ?? (await asaas('/customers', { method: 'POST',
          body: JSON.stringify({ name: est.razao_social, cpfCnpj: doc, email: est.email }) })).id
      } catch (_) { /* documento inválido no gateway: usa o cliente padrão */ }
    }
    // ASAAS_CUSTOMER_ID pode ser o id (cus_...) ou o CPF/CNPJ de um cliente já cadastrado no Asaas
    if (customer && !customer.startsWith('cus_')) {
      const found = await asaas(`/customers?cpfCnpj=${customer.replace(/\D/g, '')}`)
      customer = found.data?.[0]?.id
    }
    if (!customer) throw new Error('configure ASAAS_CUSTOMER_ID ou cadastre CPF/CNPJ válido')

    const venc = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
    const pay = await asaas('/payments', { method: 'POST', body: JSON.stringify({
      customer, billingType: 'UNDEFINED', value: Number(c.valor), dueDate: venc,
      description: `Taxa de Fomento e Infraestrutura Turística - voucher ${c.vouchers.codigo}`,
      externalReference: c.id,
    }) })
    const pix = await asaas(`/payments/${pay.id}/pixQrCode`).catch(() => null)

    await admin.from('cobrancas').update({
      gateway: 'asaas', gateway_id: pay.id, link_pagamento: pay.invoiceUrl, pix_copia_cola: pix?.payload ?? null,
    }).eq('id', c.id)
    return new Response(JSON.stringify({ ok: true }), { headers: { ...cors, 'Content-Type': 'application/json' } })
  } catch (e) {
    return new Response(JSON.stringify({ error: String((e as Error).message) }), { status: 400, headers: { ...cors, 'Content-Type': 'application/json' } })
  }
})
