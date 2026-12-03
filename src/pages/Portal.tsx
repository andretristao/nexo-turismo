import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, NavLink, useNavigate, useParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { supabase, brl, dataBR, dataHoraBR } from '../lib/supabase'

const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ')
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const mesBR = (m: string) => { const [a, n] = m.split('-'); return `${MESES[+n - 1]}/${a.slice(2)}` }

function Casca({ children }: { children: ReactNode }) {
  return (
    <div className="portal">
      <header>
        <Link to="/portal" className="marca">Turismo Palmeiras</Link>
        <nav>
          <NavLink to="/portal/cadastro">Cadastro do visitante</NavLink>
          <NavLink to="/portal/voucher">Meu voucher</NavLink>
          <NavLink to="/portal/transparencia">Transparência</NavLink>
        </nav>
      </header>
      <main>{children}</main>
      <footer>Prefeitura Municipal de Palmeiras/BA · Secretaria Municipal de Turismo e Cultura · <Link to="/">Acesso restrito</Link></footer>
    </div>
  )
}

export function PortalInicio() {
  return (
    <Casca>
      <section className="hero">
        <h1>Bem-vindo a Palmeiras, Chapada Diamantina</h1>
        <p>Vale do Capão, Morro do Pai Inácio, Cachoeira da Fumaça. Antes de visitar os atrativos, faça o cadastro e recolha a Taxa de Fomento e Infraestrutura Turística Sustentável (Lei Municipal nº 980/2025). O valor é investido na conservação das trilhas e na infraestrutura do município.</p>
        <div className="atalhos">
          <Link className="botao" to="/portal/cadastro">Fazer meu cadastro</Link>
          <Link className="botao sec" to="/portal/voucher">Consultar meu voucher</Link>
        </div>
      </section>
      <div className="passos">
        <div className="cartao"><b>1. Cadastre-se</b><p>Informe quem vai visitar, a origem e o período da estadia. Leva 2 minutos.</p></div>
        <div className="cartao"><b>2. Pague por Pix</b><p>A taxa é calculada na hora. Crianças e idosos são isentos.</p></div>
        <div className="cartao"><b>3. Apresente o QR Code</b><p>Mostre o voucher no celular nos pontos de controle dos atrativos.</p></div>
      </div>
    </Casca>
  )
}

type Pessoa = { nome: string; documento: string; data_nascimento: string; cidade: string; uf: string; pais: string; email: string; telefone: string }
const vazio = (): Pessoa => ({ nome: '', documento: '', data_nascimento: '', cidade: '', uf: '', pais: 'Brasil', email: '', telefone: '' })

export function PortalCadastro() {
  const nav = useNavigate()
  const hoje = new Date().toISOString().slice(0, 10)
  const [estabs, setEstabs] = useState<any[]>([])
  const [estab, setEstab] = useState('')
  const [chegada, setChegada] = useState(hoje)
  const [saida, setSaida] = useState('')
  const [pessoas, setPessoas] = useState<Pessoa[]>([vazio()])
  const [aceite, setAceite] = useState(false)
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  useEffect(() => { supabase.rpc('estabelecimentos_publicos').then(({ data }) => setEstabs(data ?? [])) }, [])
  const muda = (i: number, campo: keyof Pessoa, valor: string) => setPessoas(pessoas.map((p, j) => j === i ? { ...p, [campo]: valor } : p))

  async function enviar(e: FormEvent) {
    e.preventDefault(); setErro(''); setEnviando(true)
    const { data, error } = await supabase.rpc('autocadastro', { p: { estabelecimento_id: estab, chegada, saida, visitantes: pessoas } })
    setEnviando(false)
    if (error) { setErro(error.message); return }
    nav(`/portal/voucher/${(data as any).codigo}`)
  }

  return (
    <Casca>
      <h1>Cadastro do visitante</h1>
      <form onSubmit={enviar}>
        <div className="cartao">
          <h2>Estadia</h2>
          <div className="grade">
            <label>Chegada *<input type="date" required min={hoje} value={chegada} onChange={e => setChegada(e.target.value)} /></label>
            <label>Saída *<input type="date" required min={chegada} value={saida} onChange={e => setSaida(e.target.value)} /></label>
            <label>Hospedagem ou operadora
              <select value={estab} onChange={e => setEstab(e.target.value)}>
                <option value="">Não informado / bate-volta</option>
                {estabs.map(e => <option key={e.id} value={e.id}>{e.nome}</option>)}
              </select>
            </label>
          </div>
        </div>
        {pessoas.map((p, i) => (
          <div className="cartao" key={i}>
            <div className="topo"><h2>Visitante {i + 1}</h2>{i > 0 && <button type="button" className="link" onClick={() => setPessoas(pessoas.filter((_, j) => j !== i))}>Remover</button>}</div>
            <div className="grade">
              <label>Nome completo *<input required value={p.nome} onChange={e => muda(i, 'nome', e.target.value)} /></label>
              <label>CPF / documento<input value={p.documento} onChange={e => muda(i, 'documento', e.target.value)} /></label>
              <label>Data de nascimento *<input type="date" required value={p.data_nascimento} onChange={e => muda(i, 'data_nascimento', e.target.value)} /></label>
              <label>Cidade de origem<input value={p.cidade} onChange={e => muda(i, 'cidade', e.target.value)} /></label>
              <label>UF<select value={p.uf} onChange={e => muda(i, 'uf', e.target.value)}><option value="">-</option>{UFS.map(u => <option key={u}>{u}</option>)}</select></label>
              <label>País<input value={p.pais} onChange={e => muda(i, 'pais', e.target.value)} /></label>
              {i === 0 && <label>E-mail<input type="email" value={p.email} onChange={e => muda(i, 'email', e.target.value)} /></label>}
              {i === 0 && <label>Celular<input value={p.telefone} onChange={e => muda(i, 'telefone', e.target.value)} /></label>}
            </div>
          </div>
        ))}
        {pessoas.length < 10 && <p><button type="button" className="sec" onClick={() => setPessoas([...pessoas, vazio()])}>+ Adicionar visitante</button></p>}
        <label className="aceite"><input type="checkbox" required checked={aceite} onChange={e => setAceite(e.target.checked)} />
          Autorizo o uso destes dados pela Prefeitura de Palmeiras para controle do fluxo turístico e cobrança da taxa municipal, nos termos da LGPD (Lei nº 13.709/2018).</label>
        {erro && <p className="erro">{erro}</p>}
        <button type="submit" disabled={enviando}>{enviando ? 'Enviando...' : 'Gerar meu voucher'}</button>
      </form>
    </Casca>
  )
}

export function PortalVoucher() {
  const { codigo } = useParams()
  const nav = useNavigate()
  const [busca, setBusca] = useState('')
  const [v, setV] = useState<any>(null)
  const [msg, setMsg] = useState('')

  async function carregar() {
    if (!codigo) return
    const { data } = await supabase.rpc('consultar_voucher', { p_codigo: codigo })
    setV(data ?? false)
  }
  useEffect(() => { carregar() }, [codigo])
  // Enquanto aguarda pagamento, confere a baixa automática a cada 5 s
  useEffect(() => {
    if (v?.status !== 'pendente' || !v?.cobranca?.pix) return
    const t = setInterval(carregar, 5000)
    return () => clearInterval(t)
  }, [v?.status, v?.cobranca?.pix])

  async function gerarPix() {
    setMsg('Gerando Pix...')
    const { error } = await supabase.functions.invoke('cobranca-pix', { body: { codigo } })
    setMsg(error ? 'Não foi possível gerar o Pix agora. Tente novamente em instantes.' : '')
    carregar()
  }

  if (!codigo) return (
    <Casca>
      <h1>Consultar voucher</h1>
      <form className="filtros" onSubmit={e => { e.preventDefault(); if (busca) nav(`/portal/voucher/${busca.trim().toUpperCase()}`) }}>
        <input placeholder="Código do voucher" value={busca} onChange={e => setBusca(e.target.value)} />
        <button type="submit">Consultar</button>
      </form>
    </Casca>
  )
  if (v === null) return <Casca><p>Carregando...</p></Casca>
  if (v === false) return <Casca><h1>Voucher não encontrado</h1><p>Confira o código e tente de novo. <Link to="/portal/voucher">Voltar</Link></p></Casca>

  const pago = v.status === 'pago' || v.status === 'isento' || v.status === 'utilizado'
  return (
    <Casca>
      <div className="duas">
        <div className="cartao centro">
          <h2>Seu voucher turístico</h2>
          <QRCodeSVG value={v.codigo} size={200} />
          <p className="codigo">{v.codigo}</p>
          <p>{v.pessoas} pessoa(s){v.isentos > 0 && `, ${v.isentos} isenta(s)`} · válido de {dataBR(v.valido_de)} a {dataBR(v.valido_ate)}</p>
          {v.hospedagem && <p>{v.hospedagem}</p>}
          <p><span className={`selo ${v.status}`}>{pago ? 'Liberado para visitação' : v.status === 'cancelado' ? 'Cancelado' : 'Aguardando pagamento'}</span></p>
          <p className="dica">Guarde este código ou tire um print. Ele será lido nos pontos de controle.</p>
        </div>
        <div className="cartao">
          <h2>Taxa de Fomento e Infraestrutura Turística</h2>
          <p className="grande">{brl(v.valor_total)}</p>
          {pago && <p className="ok-texto">✓ {v.status === 'isento' ? 'Isento de taxa' : `Pagamento confirmado${v.cobranca?.pago_em ? ' em ' + dataHoraBR(v.cobranca.pago_em) : ''}`}. Boa visita!</p>}
          {v.status === 'pendente' && (v.cobranca?.pix ? (
            <>
              <p>Pague com o Pix abaixo. A confirmação aparece aqui automaticamente.</p>
              <QRCodeSVG value={v.cobranca.pix} size={170} />
              <textarea readOnly rows={3} value={v.cobranca.pix} />
              <button className="sec" onClick={() => navigator.clipboard.writeText(v.cobranca.pix)}>Copiar Pix copia e cola</button>
              {v.cobranca.link && <p><a href={v.cobranca.link} target="_blank">Pagar por boleto ou cartão</a></p>}
            </>
          ) : <button onClick={gerarPix}>Pagar com Pix</button>)}
          {msg && <p className="dica">{msg}</p>}
        </div>
      </div>
    </Casca>
  )
}

function Barras({ dados, rotulo, valor, formato }: { dados: any[]; rotulo: (d: any) => string; valor: (d: any) => number; formato?: (n: number) => string }) {
  const max = Math.max(1, ...dados.map(valor))
  return (
    <div className="barras">
      {dados.map((d, i) => (
        <div key={i} className="barra-linha">
          <span>{rotulo(d)}</span>
          <div><i style={{ width: `${(valor(d) / max) * 100}%` }} /></div>
          <b>{formato ? formato(valor(d)) : valor(d).toLocaleString('pt-BR')}</b>
        </div>
      ))}
      {dados.length === 0 && <p className="dica">Sem dados no período.</p>}
    </div>
  )
}

export function PortalTransparencia() {
  const [e, setE] = useState<any>(null)
  useEffect(() => { supabase.rpc('estatisticas_publicas').then(({ data }) => setE(data)) }, [])
  if (!e) return <Casca><p>Carregando...</p></Casca>
  return (
    <Casca>
      <h1>Transparência do turismo</h1>
      <p className="dica">Dados agregados, sem informações pessoais. Atualizado em {dataHoraBR(e.atualizado_em)}.</p>
      <div className="kpis">
        <div className="kpi"><span>Visitantes no ano</span><b>{e.totais.visitantes_ano.toLocaleString('pt-BR')}</b></div>
        <div className="kpi"><span>Taxa arrecadada no ano</span><b>{brl(e.totais.arrecadacao_ano)}</b></div>
        <div className="kpi"><span>Hospedagens cadastradas</span><b>{e.totais.hospedagens}</b></div>
        <div className="kpi"><span>Operadoras e agências</span><b>{e.totais.operadoras}</b></div>
      </div>
      <div className="duas">
        <div className="cartao"><h2>Visitantes por mês</h2><Barras dados={e.visitantes_mes} rotulo={d => mesBR(d.mes)} valor={d => d.total} /></div>
        <div className="cartao"><h2>Arrecadação da taxa por mês</h2><Barras dados={e.arrecadacao_mes} rotulo={d => mesBR(d.mes)} valor={d => Number(d.total)} formato={brl} /></div>
        <div className="cartao"><h2>Origem dos visitantes (12 meses)</h2><Barras dados={e.procedencia_uf} rotulo={d => d.uf} valor={d => d.total} /></div>
        <div className="cartao"><h2>Entradas nos atrativos (30 dias)</h2><Barras dados={e.fluxo_atrativos} rotulo={d => d.atrativo} valor={d => d.total} /></div>
      </div>
    </Casca>
  )
}
