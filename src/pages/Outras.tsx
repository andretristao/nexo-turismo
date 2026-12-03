import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase, brl, dataHoraBR } from '../lib/supabase'
import { useAuth } from '../lib/auth'

export function Login() {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  async function entrar(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase.auth.signInWithPassword({ email, password: senha })
    if (error) setErro('E-mail ou senha inválidos.')
  }
  async function esqueci() {
    if (!email) { setErro('Informe o e-mail.'); return }
    await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin })
    setErro('Enviamos um link de redefinição para o seu e-mail.')
  }
  return (
    <div className="login">
      <form className="cartao" onSubmit={entrar}>
        <h1>Turismo Palmeiras</h1>
        <p>Ordenamento e gestão do turismo · Secretaria Municipal de Turismo e Cultura</p>
        <label>E-mail<input type="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label>Senha<input type="password" required value={senha} onChange={e => setSenha(e.target.value)} /></label>
        {erro && <p className="erro">{erro}</p>}
        <button type="submit">Entrar</button>
        <button type="button" className="link" onClick={esqueci}>Esqueci minha senha</button>
        <p className="centro"><a href="/portal">Sou visitante: ir para o Portal do Visitante</a></p>
      </form>
    </div>
  )
}

export function Painel() {
  const [k, setK] = useState<any>({})
  useEffect(() => {
    const hoje = new Date().toISOString().slice(0, 10)
    const ini = hoje.slice(0, 8) + '01'
    Promise.all([
      supabase.from('visitantes').select('id', { count: 'exact', head: true }).lte('chegada', hoje).gte('saida', hoje),
      supabase.from('vouchers').select('id', { count: 'exact', head: true }).gte('criado_em', hoje),
      supabase.from('vw_arrecadacao').select('valor').gte('dia', ini),
      supabase.from('vw_fluxo').select('pessoas').eq('dia', hoje),
      supabase.from('cobrancas').select('valor').eq('status', 'pendente'),
    ]).then(([a, b, c, d, e]) => setK({
      naCidade: a.count ?? 0, vouchersHoje: b.count ?? 0,
      arrecMes: (c.data ?? []).reduce((s, r) => s + Number(r.valor), 0),
      fluxoHoje: (d.data ?? []).reduce((s, r) => s + (r.pessoas ?? 0), 0),
      pendente: (e.data ?? []).reduce((s, r) => s + Number(r.valor), 0),
    }))
  }, [])
  return (
    <div>
      <h1>Painel</h1>
      <div className="kpis">
        <div className="kpi"><span>Visitantes na cidade hoje</span><b>{k.naCidade ?? '-'}</b></div>
        <div className="kpi"><span>Vouchers emitidos hoje</span><b>{k.vouchersHoje ?? '-'}</b></div>
        <div className="kpi"><span>Entradas em atrativos hoje</span><b>{k.fluxoHoje ?? '-'}</b></div>
        <div className="kpi"><span>Arrecadação no mês</span><b>{brl(k.arrecMes)}</b></div>
        <div className="kpi"><span>Taxas a receber</span><b>{brl(k.pendente)}</b></div>
      </div>
      <div className="atalhos">
        <Link className="botao" to="/vouchers/novo">Emitir voucher</Link>
        <Link className="botao sec" to="/visitantes">Cadastrar visitante</Link>
        <Link className="botao sec" to="/validar">Validar acesso</Link>
        <Link className="botao sec" to="/relatorios">Relatórios</Link>
      </div>
    </div>
  )
}

export function Usuarios() {
  const [perfis, setPerfis] = useState<any[]>([])
  const [estabs, setEstabs] = useState<any[]>([])
  async function carregar() {
    const [p, e] = await Promise.all([
      supabase.from('perfis').select('*').order('nome'),
      supabase.from('estabelecimentos').select('id, nome_fantasia, razao_social').order('razao_social'),
    ])
    setPerfis(p.data ?? []); setEstabs(e.data ?? [])
  }
  useEffect(() => { carregar() }, [])
  async function alterar(id: string, campo: string, valor: any) {
    await supabase.from('perfis').update({ [campo]: valor === '' ? null : valor }).eq('id', id)
    carregar()
  }
  return (
    <div>
      <h1>Usuários e permissões</h1>
      <p className="dica">Perfis: Administrador (tudo, inclusive auditoria) · Secretaria (gestão) · Hospedagem/operadora (só os próprios visitantes e vouchers) · Fiscal (validação nos pontos de controle).</p>
      <div className="tabela-wrap">
        <table>
          <thead><tr><th>Nome</th><th>Perfil</th><th>Vínculo</th><th>Ativo</th></tr></thead>
          <tbody>{perfis.map(p => (
            <tr key={p.id}>
              <td>{p.nome}</td>
              <td><select value={p.papel} onChange={e => alterar(p.id, 'papel', e.target.value)}>
                <option value="admin">Administrador</option><option value="secretaria">Secretaria</option>
                <option value="estabelecimento">Hospedagem/operadora</option><option value="fiscal">Fiscal</option>
              </select></td>
              <td><select value={p.estabelecimento_id ?? ''} onChange={e => alterar(p.id, 'estabelecimento_id', e.target.value)}>
                <option value="">-</option>
                {estabs.map(e => <option key={e.id} value={e.id}>{e.nome_fantasia || e.razao_social}</option>)}
              </select></td>
              <td><input type="checkbox" checked={p.ativo} onChange={e => alterar(p.id, 'ativo', e.target.checked)} /></td>
            </tr>))}</tbody>
        </table>
      </div>
    </div>
  )
}

export function Auditoria() {
  const [linhas, setLinhas] = useState<any[]>([])
  const [tabela, setTabela] = useState('')
  useEffect(() => {
    let q = supabase.from('auditoria').select('*').order('quando', { ascending: false }).limit(300)
    if (tabela) q = q.eq('tabela', tabela)
    q.then(({ data }) => setLinhas(data ?? []))
  }, [tabela])
  return (
    <div>
      <h1>Auditoria (LGPD)</h1>
      <p className="dica">Toda inclusão, alteração e exclusão fica registrada com usuário, data/hora e dados antes e depois.</p>
      <div className="filtros">
        <select value={tabela} onChange={e => setTabela(e.target.value)}>
          <option value="">Todas as tabelas</option>
          {['visitantes', 'vouchers', 'cobrancas', 'estabelecimentos', 'atrativos', 'taxa_regras', 'perfis'].map(t => <option key={t}>{t}</option>)}
        </select>
      </div>
      <div className="tabela-wrap">
        <table>
          <thead><tr><th>Quando</th><th>Tabela</th><th>Operação</th><th>Usuário</th><th>Alteração</th></tr></thead>
          <tbody>{linhas.map(l => (
            <tr key={l.id}><td className="nowrap">{dataHoraBR(l.quando)}</td><td>{l.tabela}</td><td>{l.operacao}</td>
              <td>{l.usuario?.slice(0, 8) ?? 'sistema'}</td>
              <td><details><summary>ver</summary><pre>{JSON.stringify({ antes: l.dados_antes, depois: l.dados_depois }, null, 1)}</pre></details></td></tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  )
}

export function Suporte() {
  const { perfil } = useAuth()
  const [chamados, setChamados] = useState<any[]>([])
  const [texto, setTexto] = useState('')
  const [prior, setPrior] = useState('normal')
  async function carregar() {
    const { data } = await supabase.from('chamados').select('*').order('criado_em', { ascending: false })
    setChamados(data ?? [])
  }
  useEffect(() => { carregar() }, [])
  async function abrir(e: FormEvent) {
    e.preventDefault()
    await supabase.from('chamados').insert({ descricao: texto, prioridade: prior })
    setTexto(''); carregar()
  }
  return (
    <div>
      <h1>Suporte técnico</h1>
      <div className="cartao">
        <h2>Canais de atendimento</h2>
        <p>Chamados pelo sistema (abaixo), e-mail <b>suporte@nexoprojetosdesign.com.br</b> e WhatsApp, em dias úteis das 8h às 18h.</p>
        <h2>Procedimento de correção de falhas</h2>
        <ol>
          <li>Abertura do chamado, com número e registro de data/hora.</li>
          <li>Triagem e resposta: falha crítica (sistema fora do ar ou cobrança parada) em até 2 horas úteis; demais em até 1 dia útil.</li>
          <li>Correção: crítica em até 8 horas úteis; demais em até 3 dias úteis.</li>
          <li>Comunicação da solução e encerramento do chamado com o solicitante.</li>
        </ol>
      </div>
      <form className="cartao" onSubmit={abrir}>
        <h2>Abrir chamado</h2>
        <label>Prioridade<select value={prior} onChange={e => setPrior(e.target.value)}>
          <option value="normal">Normal</option><option value="critica">Crítica</option></select></label>
        <label>Descrição<textarea required value={texto} onChange={e => setTexto(e.target.value)} /></label>
        <button type="submit">Enviar</button>
      </form>
      <div className="tabela-wrap">
        <table>
          <thead><tr><th>Nº</th><th>Aberto em</th><th>Prioridade</th><th>Descrição</th><th>Status</th></tr></thead>
          <tbody>{chamados.map(c => (
            <tr key={c.id}><td>{c.numero}</td><td>{dataHoraBR(c.criado_em)}</td><td>{c.prioridade}</td><td>{c.descricao}</td>
              <td>{perfil?.papel === 'admin'
                ? <select value={c.status} onChange={async e => { await supabase.from('chamados').update({ status: e.target.value }).eq('id', c.id); carregar() }}>
                    <option>aberto</option><option>em andamento</option><option>resolvido</option></select>
                : c.status}</td></tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  )
}
