import { useEffect, useState } from 'react'
import { supabase, brl, dataBR } from '../lib/supabase'
import { exportarCsv, exportarXlsx } from '../lib/exportar'

const hoje = () => new Date().toISOString().slice(0, 10)
function periodo(p: string): [string, string] {
  const d = new Date()
  if (p === 'dia') return [hoje(), hoje()]
  if (p === 'mes') return [new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10), hoje()]
  if (p === 'ano') return [`${d.getFullYear()}-01-01`, hoje()]
  return ['', '']
}

type Aba = 'arrecadacao' | 'estab' | 'fluxo' | 'procedencia'

export default function Relatorios() {
  const [aba, setAba] = useState<Aba>('arrecadacao')
  const [preset, setPreset] = useState('mes')
  const [[ini, fim], setIntervalo] = useState(periodo('mes'))
  const [linhas, setLinhas] = useState<any[]>([])

  useEffect(() => { if (preset !== 'intervalo') setIntervalo(periodo(preset)) }, [preset])

  useEffect(() => {
    async function carregar() {
      if (aba === 'arrecadacao' || aba === 'estab') {
        const { data } = await supabase.from('vw_arrecadacao').select('*').gte('dia', ini).lte('dia', fim).order('dia')
        const d = data ?? []
        if (aba === 'arrecadacao') {
          const por: Record<string, any> = {}
          d.forEach(r => { por[r.dia] ??= { Data: dataBR(r.dia), Cobranças: 0, Valor: 0 }; por[r.dia].Cobranças += r.cobrancas; por[r.dia].Valor += Number(r.valor) })
          setLinhas(Object.values(por))
        } else {
          const por: Record<string, any> = {}
          d.forEach(r => { const k = r.nome_fantasia ?? 'Sem vínculo'; por[k] ??= { 'Hospedagem/operadora': k, Tipo: r.tipo ?? '-', Cobranças: 0, Valor: 0 }; por[k].Cobranças += r.cobrancas; por[k].Valor += Number(r.valor) })
          setLinhas(Object.values(por).sort((a: any, b: any) => b.Valor - a.Valor))
        }
      } else if (aba === 'fluxo') {
        const { data } = await supabase.from('vw_fluxo').select('*').gte('dia', ini).lte('dia', fim).order('dia')
        setLinhas((data ?? []).map(r => ({ Data: dataBR(r.dia), Atrativo: r.atrativo, Entradas: r.entradas ?? 0, Pessoas: r.pessoas ?? 0, Negados: r.negados ?? 0 })))
      } else {
        const { data } = await supabase.from('vw_procedencia').select('*').gte('chegada', ini).lte('chegada', fim)
        const por: Record<string, any> = {}
        ;(data ?? []).forEach(r => { const k = `${r.cidade ?? '-'}/${r.uf ?? '-'}/${r.pais ?? ''}`; por[k] ??= { Cidade: r.cidade, UF: r.uf, País: r.pais, Visitantes: 0 }; por[k].Visitantes += r.visitantes })
        setLinhas(Object.values(por).sort((a: any, b: any) => b.Visitantes - a.Visitantes))
      }
    }
    if (ini && fim) carregar()
  }, [aba, ini, fim])

  const colunas = linhas[0] ? Object.keys(linhas[0]) : []
  const totalValor = linhas.reduce((s, l) => s + (l.Valor ?? 0), 0)
  const totalPessoas = linhas.reduce((s, l) => s + (l.Pessoas ?? l.Visitantes ?? 0), 0)
  const nome = `relatorio-${aba}-${ini}-a-${fim}`

  return (
    <div>
      <h1>Relatórios</h1>
      <div className="abas">
        {([['arrecadacao', 'Arrecadação por período'], ['estab', 'Arrecadação por hospedagem/operadora'], ['fluxo', 'Fluxo turístico'], ['procedencia', 'Procedência dos visitantes']] as [Aba, string][])
          .map(([k, v]) => <button key={k} className={aba === k ? '' : 'sec'} onClick={() => setAba(k)}>{v}</button>)}
      </div>
      <div className="filtros">
        <select value={preset} onChange={e => setPreset(e.target.value)}>
          <option value="dia">Hoje</option><option value="mes">Mês atual</option>
          <option value="ano">Ano atual</option><option value="intervalo">Intervalo de datas</option>
        </select>
        <input type="date" value={ini} disabled={preset !== 'intervalo'} onChange={e => setIntervalo([e.target.value, fim])} />
        <input type="date" value={fim} disabled={preset !== 'intervalo'} onChange={e => setIntervalo([ini, e.target.value])} />
        <button className="sec" onClick={() => exportarXlsx(nome, linhas)}>Exportar Excel</button>
        <button className="sec" onClick={() => exportarCsv(nome, linhas)}>Exportar CSV</button>
      </div>
      <div className="tabela-wrap">
        <table>
          <thead><tr>{colunas.map(c => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>
            {linhas.map((l, i) => <tr key={i}>{colunas.map(c => <td key={c}>{c === 'Valor' ? brl(l[c]) : l[c]}</td>)}</tr>)}
            {linhas.length === 0 && <tr><td className="vazio">Sem dados no período.</td></tr>}
          </tbody>
          {linhas.length > 0 && (
            <tfoot><tr><td colSpan={colunas.length}><b>Total: {colunas.includes('Valor') ? brl(totalValor) : `${totalPessoas} pessoas`}</b></td></tr></tfoot>
          )}
        </table>
      </div>
    </div>
  )
}
