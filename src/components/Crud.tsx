import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'

export type Campo = {
  nome: string
  rotulo: string
  tipo?: 'text' | 'number' | 'date' | 'email' | 'checkbox' | 'select' | 'textarea'
  opcoes?: { valor: string; rotulo: string }[]
  obrigatorio?: boolean
  naLista?: boolean
  formatar?: (v: any) => string
}

type Props = {
  tabela: string
  titulo: string
  campos: Campo[]
  ordem?: string
  busca?: string[]           // colunas para pesquisa
  padrao?: Record<string, any>
  podeEditar?: boolean
  extraAcao?: (linha: any) => React.ReactNode
}

export default function Crud({ tabela, titulo, campos, ordem = 'criado_em', busca = [], padrao = {}, podeEditar = true, extraAcao }: Props) {
  const [linhas, setLinhas] = useState<any[]>([])
  const [editando, setEditando] = useState<any | null>(null)
  const [termo, setTermo] = useState('')
  const [erro, setErro] = useState('')

  async function carregar() {
    let q = supabase.from(tabela).select('*').order(ordem, { ascending: false }).limit(500)
    if (termo && busca.length) q = q.or(busca.map(c => `${c}.ilike.%${termo}%`).join(','))
    const { data, error } = await q
    if (error) setErro(error.message)
    setLinhas(data ?? [])
  }
  useEffect(() => { carregar() }, [tabela, termo])

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    const { id, ...dados } = editando
    for (const c of campos) if (dados[c.nome] === '') dados[c.nome] = null
    const { error } = id
      ? await supabase.from(tabela).update(dados).eq('id', id)
      : await supabase.from(tabela).insert(dados)
    if (error) { setErro(error.message); return }
    setEditando(null)
    carregar()
  }

  const lista = campos.filter(c => c.naLista !== false)

  return (
    <div>
      <div className="topo">
        <h1>{titulo}</h1>
        {podeEditar && <button onClick={() => setEditando({ ...padrao })}>+ Novo</button>}
      </div>
      {busca.length > 0 && (
        <input className="busca" placeholder="Pesquisar..." value={termo} onChange={e => setTermo(e.target.value)} />
      )}
      {erro && <p className="erro">{erro}</p>}

      {editando && (
        <form className="cartao form" onSubmit={salvar}>
          <h2>{editando.id ? 'Editar' : 'Novo cadastro'}</h2>
          <div className="grade">
            {campos.map(c => (
              <label key={c.nome} className={c.tipo === 'textarea' ? 'largo' : ''}>
                {c.rotulo}{c.obrigatorio && ' *'}
                {c.tipo === 'select' ? (
                  <select required={c.obrigatorio} value={editando[c.nome] ?? ''}
                    onChange={e => setEditando({ ...editando, [c.nome]: e.target.value })}>
                    <option value="">Selecione</option>
                    {c.opcoes?.map(o => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
                  </select>
                ) : c.tipo === 'checkbox' ? (
                  <input type="checkbox" checked={!!editando[c.nome]}
                    onChange={e => setEditando({ ...editando, [c.nome]: e.target.checked })} />
                ) : c.tipo === 'textarea' ? (
                  <textarea value={editando[c.nome] ?? ''}
                    onChange={e => setEditando({ ...editando, [c.nome]: e.target.value })} />
                ) : (
                  <input type={c.tipo ?? 'text'} required={c.obrigatorio} step={c.tipo === 'number' ? 'any' : undefined}
                    value={editando[c.nome] ?? ''}
                    onChange={e => setEditando({ ...editando, [c.nome]: e.target.value })} />
                )}
              </label>
            ))}
          </div>
          <div className="acoes">
            <button type="submit">Salvar</button>
            <button type="button" className="sec" onClick={() => setEditando(null)}>Cancelar</button>
          </div>
        </form>
      )}

      <div className="tabela-wrap">
        <table>
          <thead><tr>{lista.map(c => <th key={c.nome}>{c.rotulo}</th>)}<th></th></tr></thead>
          <tbody>
            {linhas.map(l => (
              <tr key={l.id}>
                {lista.map(c => (
                  <td key={c.nome}>{c.formatar ? c.formatar(l[c.nome])
                    : c.tipo === 'checkbox' ? (l[c.nome] ? 'Sim' : 'Não')
                    : c.tipo === 'select' ? (c.opcoes?.find(o => o.valor === l[c.nome])?.rotulo ?? l[c.nome])
                    : l[c.nome]}</td>
                ))}
                <td className="nowrap">
                  {extraAcao?.(l)}
                  {podeEditar && <button className="link" onClick={() => setEditando(l)}>Editar</button>}
                </td>
              </tr>
            ))}
            {linhas.length === 0 && <tr><td colSpan={lista.length + 1} className="vazio">Nenhum registro.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
