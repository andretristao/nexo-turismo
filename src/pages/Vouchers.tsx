import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { supabase, brl, dataBR, dataHoraBR } from '../lib/supabase'
import { useAuth } from '../lib/auth'

const STATUS: Record<string, string> = {
  pendente: 'Aguardando pagamento', pago: 'Pago', utilizado: 'Utilizado', cancelado: 'Cancelado', isento: 'Isento',
}

export function Vouchers() {
  const [linhas, setLinhas] = useState<any[]>([])
  const [status, setStatus] = useState('')
  const [codigo, setCodigo] = useState('')

  useEffect(() => {
    let q = supabase.from('vouchers')
      .select('*, estabelecimentos(nome_fantasia, razao_social), voucher_visitantes(count)')
      .order('criado_em', { ascending: false }).limit(300)
    if (status) q = q.eq('status', status)
    if (codigo) q = q.ilike('codigo', `%${codigo}%`)
    q.then(({ data }) => setLinhas(data ?? []))
  }, [status, codigo])

  return (
    <div>
      <div className="topo"><h1>Vouchers</h1><Link className="botao" to="/vouchers/novo">+ Emitir voucher</Link></div>
      <div className="filtros">
        <input placeholder="Código" value={codigo} onChange={e => setCodigo(e.target.value)} />
        <select value={status} onChange={e => setStatus(e.target.value)}>
          <option value="">Todos os status</option>
          {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <div className="tabela-wrap">
        <table>
          <thead><tr><th>Código</th><th>Emitido</th><th>Validade</th><th>Pessoas</th><th>Hospedagem/operadora</th><th>Taxa</th><th>Status</th></tr></thead>
          <tbody>
            {linhas.map(v => (
              <tr key={v.id}>
                <td><Link to={`/vouchers/${v.id}`}><b>{v.codigo}</b></Link></td>
                <td>{dataBR(v.criado_em)}</td>
                <td>{dataBR(v.valido_de)} a {dataBR(v.valido_ate)}</td>
                <td>{v.voucher_visitantes?.[0]?.count ?? 0}</td>
                <td>{v.estabelecimentos?.nome_fantasia || v.estabelecimentos?.razao_social || '-'}</td>
                <td>{brl(v.valor_total)}</td>
                <td><span className={`selo ${v.status}`}>{STATUS[v.status]}</span></td>
              </tr>
            ))}
            {linhas.length === 0 && <tr><td colSpan={7} className="vazio">Nenhum voucher.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function NovoVoucher() {
  const { perfil, gestao } = useAuth()
  const nav = useNavigate()
  const [visitantes, setVisitantes] = useState<any[]>([])
  const [estabs, setEstabs] = useState<any[]>([])
  const [estab, setEstab] = useState(perfil?.estabelecimento_id ?? '')
  const [sel, setSel] = useState<string[]>([])
  const [busca, setBusca] = useState('')
  const [erro, setErro] = useState('')

  useEffect(() => {
    supabase.from('estabelecimentos').select('id, nome_fantasia, razao_social').eq('ativo', true).order('razao_social')
      .then(({ data }) => setEstabs(data ?? []))
  }, [])
  useEffect(() => {
    let q = supabase.from('visitantes').select('*').gte('saida', new Date().toISOString().slice(0, 10))
      .order('criado_em', { ascending: false }).limit(200)
    if (estab) q = q.eq('estabelecimento_id', estab)
    if (busca) q = q.or(`nome.ilike.%${busca}%,documento.ilike.%${busca}%`)
    q.then(({ data }) => setVisitantes(data ?? []))
  }, [estab, busca])

  async function emitir() {
    setErro('')
    const { data, error } = await supabase.rpc('emitir_voucher', { p_visitantes: sel, p_estab: estab || null })
    if (error) { setErro(error.message); return }
    nav(`/vouchers/${(data as any).id}`)
  }

  return (
    <div>
      <h1>Emitir voucher</h1>
      <div className="cartao">
        <p>Selecione os visitantes do grupo. A taxa é calculada automaticamente para cada pessoa.</p>
        <div className="filtros">
          {gestao && (
            <select value={estab} onChange={e => setEstab(e.target.value)}>
              <option value="">Todas as hospedagens/operadoras</option>
              {estabs.map(e => <option key={e.id} value={e.id}>{e.nome_fantasia || e.razao_social}</option>)}
            </select>
          )}
          <input placeholder="Pesquisar visitante" value={busca} onChange={e => setBusca(e.target.value)} />
          <Link to="/visitantes">Cadastrar visitante</Link>
        </div>
        <div className="tabela-wrap">
          <table>
            <thead><tr><th></th><th>Nome</th><th>Documento</th><th>Origem</th><th>Permanência</th></tr></thead>
            <tbody>
              {visitantes.map(v => (
                <tr key={v.id}>
                  <td><input type="checkbox" checked={sel.includes(v.id)}
                    onChange={e => setSel(e.target.checked ? [...sel, v.id] : sel.filter(x => x !== v.id))} /></td>
                  <td>{v.nome}</td><td>{v.documento}</td><td>{v.cidade}/{v.uf}</td>
                  <td>{dataBR(v.chegada)} a {dataBR(v.saida)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {erro && <p className="erro">{erro}</p>}
        <div className="acoes"><button disabled={!sel.length} onClick={emitir}>Emitir voucher ({sel.length} pessoa{sel.length === 1 ? '' : 's'})</button></div>
      </div>
    </div>
  )
}

export function VoucherDetalhe() {
  const { id } = useParams()
  const { gestao } = useAuth()
  const [v, setV] = useState<any>(null)
  const [msg, setMsg] = useState('')

  async function carregar() {
    const { data } = await supabase.from('vouchers')
      .select('*, estabelecimentos(*), voucher_visitantes(valor_taxa, isento, visitantes(*)), cobrancas(*), acessos(*, atrativos(nome))')
      .eq('id', id).single()
    setV(data)
  }
  useEffect(() => { carregar() }, [id])
  if (!v) return <p>Carregando...</p>

  const cob = (v.cobrancas ?? []).find((c: any) => c.status !== 'cancelada') ?? v.cobrancas?.[0]

  async function gerarPix() {
    setMsg('Gerando cobrança...')
    const { error } = await supabase.functions.invoke('cobranca-pix', { body: { cobranca_id: cob.id } })
    setMsg(error ? 'Erro ao gerar Pix: ' + error.message : '')
    carregar()
  }
  async function baixaManual() {
    if (!confirm('Confirmar o recebimento desta taxa?')) return
    await supabase.rpc('baixar_cobranca', { p_cobranca: cob.id, p_gateway_id: 'baixa-manual' })
    carregar()
  }
  async function cancelar() {
    const motivo = prompt('Motivo do cancelamento:')
    if (!motivo) return
    const { error } = await supabase.rpc('cancelar_voucher', { p_voucher: v.id, p_motivo: motivo })
    if (error) setMsg(error.message)
    carregar()
  }

  return (
    <div>
      <div className="topo">
        <h1>Voucher {v.codigo}</h1>
        <button className="sec" onClick={() => window.print()}>Imprimir</button>
      </div>
      <div className="duas">
        <div className="cartao centro voucher-impresso">
          <h2>Voucher turístico · Palmeiras/BA</h2>
          <QRCodeSVG value={v.codigo} size={200} />
          <p className="codigo">{v.codigo}</p>
          <p>Válido de {dataBR(v.valido_de)} a {dataBR(v.valido_ate)}</p>
          <p><span className={`selo ${v.status}`}>{STATUS[v.status]}</span></p>
          {v.motivo_cancelamento && <p className="erro">Cancelado: {v.motivo_cancelamento}</p>}
        </div>
        <div className="cartao">
          <h2>Taxa de Fomento e Infraestrutura Turística</h2>
          <p className="grande">{brl(v.valor_total)}</p>
          {cob && (
            <>
              <p>Cobrança: <b>{cob.status}</b>{cob.pago_em && ` em ${dataHoraBR(cob.pago_em)}`}</p>
              {cob.status === 'pendente' && (
                cob.pix_copia_cola ? (
                  <>
                    <QRCodeSVG value={cob.pix_copia_cola} size={160} />
                    <textarea readOnly value={cob.pix_copia_cola} rows={3} />
                    {cob.link_pagamento && <p><a href={cob.link_pagamento} target="_blank">Link de pagamento (Pix/boleto)</a></p>}
                  </>
                ) : <button onClick={gerarPix}>Gerar Pix / boleto</button>
              )}
              {gestao && cob.status === 'pendente' && <button className="sec" onClick={baixaManual}>Baixa manual</button>}
            </>
          )}
          {msg && <p className="dica">{msg}</p>}
          {v.status !== 'cancelado' && <p><button className="perigo" onClick={cancelar}>Cancelar voucher</button></p>}
        </div>
      </div>

      <div className="cartao">
        <h2>Visitantes ({v.voucher_visitantes.length})</h2>
        <p>Hospedagem/operadora: <b>{v.estabelecimentos?.nome_fantasia || v.estabelecimentos?.razao_social || '-'}</b></p>
        <table>
          <thead><tr><th>Nome</th><th>Documento</th><th>Origem</th><th>Taxa</th></tr></thead>
          <tbody>{v.voucher_visitantes.map((vv: any) => (
            <tr key={vv.visitantes.id}><td>{vv.visitantes.nome}</td><td>{vv.visitantes.documento}</td>
              <td>{vv.visitantes.cidade}/{vv.visitantes.uf}</td><td>{vv.isento ? 'Isento' : brl(vv.valor_taxa)}</td></tr>
          ))}</tbody>
        </table>
      </div>

      <div className="cartao">
        <h2>Histórico de uso</h2>
        <table>
          <thead><tr><th>Data/hora</th><th>Atrativo</th><th>Resultado</th></tr></thead>
          <tbody>
            <tr><td>{dataHoraBR(v.criado_em)}</td><td>-</td><td>Emitido</td></tr>
            {(v.cobrancas ?? []).filter((c: any) => c.pago_em).map((c: any) => (
              <tr key={c.id}><td>{dataHoraBR(c.pago_em)}</td><td>-</td><td>Pagamento confirmado</td></tr>))}
            {(v.acessos ?? []).map((a: any) => (
              <tr key={a.id}><td>{dataHoraBR(a.data_hora)}</td><td>{a.atrativos?.nome}</td><td>{a.resultado}</td></tr>))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
