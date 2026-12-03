import { useEffect, useState } from 'react'
import Crud, { type Campo } from '../components/Crud'
import { supabase, brl, dataBR } from '../lib/supabase'
import { useAuth } from '../lib/auth'

const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ')

export function Estabelecimentos() {
  const { gestao } = useAuth()
  const campos: Campo[] = [
    { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', obrigatorio: true, opcoes: [
      { valor: 'hospedagem', rotulo: 'Meio de hospedagem' },
      { valor: 'operadora', rotulo: 'Operadora de turismo' },
      { valor: 'agencia', rotulo: 'Agência de turismo' }] },
    { nome: 'razao_social', rotulo: 'Razão social', obrigatorio: true },
    { nome: 'nome_fantasia', rotulo: 'Nome fantasia' },
    { nome: 'cnpj', rotulo: 'CNPJ/CPF' },
    { nome: 'cadastur', rotulo: 'Nº Cadastur', naLista: false },
    { nome: 'responsavel', rotulo: 'Responsável', naLista: false },
    { nome: 'telefone', rotulo: 'Telefone' },
    { nome: 'email', rotulo: 'E-mail', tipo: 'email', naLista: false },
    { nome: 'endereco', rotulo: 'Endereço', naLista: false },
    { nome: 'ativo', rotulo: 'Ativo', tipo: 'checkbox' },
  ]
  return <Crud tabela="estabelecimentos" titulo="Hospedagens e operadoras" campos={campos}
    busca={['razao_social', 'nome_fantasia', 'cnpj']} padrao={{ ativo: true }} podeEditar={gestao} />
}

export function Atrativos() {
  const { gestao } = useAuth()
  const campos: Campo[] = [
    { nome: 'nome', rotulo: 'Atrativo / ponto de controle', obrigatorio: true },
    { nome: 'descricao', rotulo: 'Descrição', tipo: 'textarea', naLista: false },
    { nome: 'capacidade_dia', rotulo: 'Capacidade por dia', tipo: 'number' },
    { nome: 'ativo', rotulo: 'Ativo', tipo: 'checkbox' },
  ]
  return <Crud tabela="atrativos" titulo="Atrativos e pontos de controle" campos={campos} ordem="nome"
    padrao={{ ativo: true }} podeEditar={gestao} />
}

export function Taxa() {
  const { gestao } = useAuth()
  const campos: Campo[] = [
    { nome: 'vigencia_inicio', rotulo: 'Vigência início', tipo: 'date', obrigatorio: true, formatar: dataBR },
    { nome: 'vigencia_fim', rotulo: 'Vigência fim', tipo: 'date', formatar: dataBR },
    { nome: 'valor_por_pessoa', rotulo: 'Valor por pessoa (R$)', tipo: 'number', obrigatorio: true, formatar: brl },
    { nome: 'cobra_por_dia', rotulo: 'Cobrar por dia de permanência', tipo: 'checkbox' },
    { nome: 'dias_maximos', rotulo: 'Máximo de dias cobrados', tipo: 'number' },
    { nome: 'idade_isencao_ate', rotulo: 'Isento até (idade)', tipo: 'number' },
    { nome: 'idade_isencao_desde', rotulo: 'Isento a partir de (idade)', tipo: 'number' },
    { nome: 'base_legal', rotulo: 'Base legal' },
  ]
  return (
    <>
      <Crud tabela="taxa_regras" titulo="Taxa de Fomento e Infraestrutura Turística Sustentável" campos={campos}
        ordem="vigencia_inicio" podeEditar={gestao}
        padrao={{ base_legal: 'Lei Municipal nº 980/2025', idade_isencao_ate: 11, idade_isencao_desde: 60 }} />
      <p className="dica">O sistema calcula a taxa automaticamente na emissão do voucher, usando a regra vigente na data de chegada do visitante.</p>
    </>
  )
}

export function Visitantes() {
  const { gestao, perfil } = useAuth()
  const [estabs, setEstabs] = useState<{ valor: string; rotulo: string }[]>([])
  useEffect(() => {
    supabase.from('estabelecimentos').select('id, nome_fantasia, razao_social').order('razao_social')
      .then(({ data }) => setEstabs((data ?? []).map(e => ({ valor: e.id, rotulo: e.nome_fantasia || e.razao_social }))))
  }, [])
  const campos: Campo[] = [
    { nome: 'nome', rotulo: 'Nome', obrigatorio: true },
    { nome: 'documento', rotulo: 'Documento (CPF/RG/Passaporte)' },
    { nome: 'data_nascimento', rotulo: 'Nascimento', tipo: 'date', naLista: false },
    { nome: 'cidade', rotulo: 'Cidade de origem' },
    { nome: 'uf', rotulo: 'UF', tipo: 'select', opcoes: UFS.map(u => ({ valor: u, rotulo: u })) },
    { nome: 'pais', rotulo: 'País', naLista: false },
    { nome: 'telefone', rotulo: 'Telefone', naLista: false },
    { nome: 'email', rotulo: 'E-mail', tipo: 'email', naLista: false },
    { nome: 'chegada', rotulo: 'Chegada', tipo: 'date', obrigatorio: true, formatar: dataBR },
    { nome: 'saida', rotulo: 'Saída', tipo: 'date', obrigatorio: true, formatar: dataBR },
    { nome: 'estabelecimento_id', rotulo: 'Hospedagem / operadora', tipo: 'select', opcoes: estabs },
  ]
  return <Crud tabela="visitantes" titulo="Visitantes" campos={campos}
    busca={['nome', 'documento', 'cidade']} podeEditar={gestao || perfil?.papel === 'estabelecimento'}
    padrao={{ pais: 'Brasil', estabelecimento_id: perfil?.estabelecimento_id ?? '' }} />
}
