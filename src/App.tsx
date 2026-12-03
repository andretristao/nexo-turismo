import { BrowserRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { useState } from 'react'
import { AuthProvider, useAuth } from './lib/auth'
import { supabase } from './lib/supabase'
import { Atrativos, Estabelecimentos, Taxa, Visitantes } from './pages/Cadastros'
import { NovoVoucher, VoucherDetalhe, Vouchers } from './pages/Vouchers'
import Validar from './pages/Validar'
import Relatorios from './pages/Relatorios'
import { Auditoria, Login, Painel, Suporte, Usuarios } from './pages/Outras'
import { PortalCadastro, PortalInicio, PortalTransparencia, PortalVoucher } from './pages/Portal'

const PAPEL: Record<string, string> = { admin: 'Administrador', secretaria: 'Secretaria', estabelecimento: 'Hospedagem/operadora', fiscal: 'Fiscal' }

function Layout() {
  const { perfil, gestao } = useAuth()
  const [menu, setMenu] = useState(false)
  const fiscal = perfil?.papel === 'fiscal'
  const links: [string, string, boolean][] = [
    ['/', 'Painel', gestao],
    ['/visitantes', 'Visitantes', !fiscal],
    ['/vouchers', 'Vouchers', !fiscal],
    ['/validar', 'Controle de acesso', gestao || fiscal],
    ['/estabelecimentos', 'Hospedagens e operadoras', gestao],
    ['/atrativos', 'Atrativos', gestao],
    ['/taxa', 'Taxa turística', gestao],
    ['/relatorios', 'Relatórios', gestao],
    ['/usuarios', 'Usuários', perfil?.papel === 'admin'],
    ['/auditoria', 'Auditoria', perfil?.papel === 'admin'],
    ['/suporte', 'Suporte', true],
  ]
  const inicio = gestao ? '/' : fiscal ? '/validar' : '/vouchers'
  return (
    <div className="app">
      <header>
        <button className="hamb" onClick={() => setMenu(!menu)}>☰</button>
        <b>Turismo Palmeiras</b>
        <span className="quem">{perfil?.nome} · {PAPEL[perfil?.papel ?? '']}</span>
        <button className="link claro" onClick={() => supabase.auth.signOut()}>Sair</button>
      </header>
      <nav className={menu ? 'aberto' : ''} onClick={() => setMenu(false)}>
        {links.filter(l => l[2]).map(([to, nome]) => <NavLink key={to} to={to} end={to === '/'}>{nome}</NavLink>)}
      </nav>
      <main>
        <Routes>
          <Route path="/" element={gestao ? <Painel /> : <Navigate to={inicio} />} />
          <Route path="/visitantes" element={<Visitantes />} />
          <Route path="/vouchers" element={<Vouchers />} />
          <Route path="/vouchers/novo" element={<NovoVoucher />} />
          <Route path="/vouchers/:id" element={<VoucherDetalhe />} />
          <Route path="/validar" element={<Validar />} />
          <Route path="/estabelecimentos" element={<Estabelecimentos />} />
          <Route path="/atrativos" element={<Atrativos />} />
          <Route path="/taxa" element={<Taxa />} />
          <Route path="/relatorios" element={<Relatorios />} />
          <Route path="/usuarios" element={<Usuarios />} />
          <Route path="/auditoria" element={<Auditoria />} />
          <Route path="/suporte" element={<Suporte />} />
          <Route path="*" element={<Navigate to={inicio} />} />
        </Routes>
      </main>
    </div>
  )
}

function Portao() {
  const { session, perfil, carregando } = useAuth()
  if (carregando) return <p className="centro">Carregando...</p>
  if (!session) return <Login />
  if (!perfil) return <p className="centro">Perfil não encontrado. Procure o administrador.</p>
  return <Layout />
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/portal" element={<PortalInicio />} />
          <Route path="/portal/cadastro" element={<PortalCadastro />} />
          <Route path="/portal/voucher" element={<PortalVoucher />} />
          <Route path="/portal/voucher/:codigo" element={<PortalVoucher />} />
          <Route path="/portal/transparencia" element={<PortalTransparencia />} />
          <Route path="*" element={<Portao />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
