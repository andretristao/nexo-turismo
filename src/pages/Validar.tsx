import { useEffect, useRef, useState } from 'react'
import { Html5Qrcode } from 'html5-qrcode'
import { supabase, dataBR } from '../lib/supabase'

export default function Validar() {
  const [atrativos, setAtrativos] = useState<any[]>([])
  const [atrativo, setAtrativo] = useState(() => localStorage.getItem('atrativo') ?? '')
  const [codigo, setCodigo] = useState('')
  const [res, setRes] = useState<any>(null)
  const [lendo, setLendo] = useState(false)
  const leitor = useRef<Html5Qrcode | null>(null)

  useEffect(() => {
    supabase.from('atrativos').select('id, nome').eq('ativo', true).order('nome')
      .then(({ data }) => setAtrativos(data ?? []))
    return () => { leitor.current?.stop().catch(() => {}) }
  }, [])

  async function validar(cod: string) {
    if (!atrativo) { alert('Selecione o ponto de controle'); return }
    const { data, error } = await supabase.rpc('validar_voucher', { p_codigo: cod, p_atrativo: atrativo })
    setRes(error ? { resultado: 'erro: ' + error.message } : data)
    setCodigo('')
  }

  async function lerQr() {
    setRes(null)
    setLendo(true)
    const q = new Html5Qrcode('leitor')
    leitor.current = q
    await q.start({ facingMode: 'environment' }, { fps: 10, qrbox: 220 }, async txt => {
      await q.stop(); setLendo(false); validar(txt)
    }, () => {})
  }

  const ok = res?.resultado === 'liberado'
  return (
    <div className="validar">
      <h1>Controle de acesso</h1>
      <label>Ponto de controle
        <select value={atrativo} onChange={e => { setAtrativo(e.target.value); localStorage.setItem('atrativo', e.target.value) }}>
          <option value="">Selecione</option>
          {atrativos.map(a => <option key={a.id} value={a.id}>{a.nome}</option>)}
        </select>
      </label>
      <div id="leitor" />
      {!lendo && <button className="enorme" onClick={lerQr}>Ler QR Code</button>}
      <form className="filtros" onSubmit={e => { e.preventDefault(); validar(codigo) }}>
        <input placeholder="Ou digite o código" value={codigo} onChange={e => setCodigo(e.target.value.toUpperCase())} />
        <button type="submit">Validar</button>
      </form>
      {res && (
        <div className={`resultado ${ok ? 'ok' : 'nok'}`}>
          <p className="grande">{ok ? 'LIBERADO' : 'NEGADO'}</p>
          {!ok && <p>{res.resultado.replace('negado: ', '')}</p>}
          {res.codigo && <p>Voucher {res.codigo} · {res.pessoas} pessoa(s) · válido até {dataBR(res.valido_ate)}</p>}
        </div>
      )}
    </div>
  )
}
