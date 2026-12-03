import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'

export type Papel = 'admin' | 'secretaria' | 'estabelecimento' | 'fiscal'
export type Perfil = { id: string; nome: string; papel: Papel; estabelecimento_id: string | null }

type Ctx = { session: Session | null; perfil: Perfil | null; carregando: boolean; gestao: boolean }
const AuthCtx = createContext<Ctx>({ session: null, perfil: null, carregando: true, gestao: false })

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [perfil, setPerfil] = useState<Perfil | null>(null)
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) { setPerfil(null); setCarregando(false); return }
    setCarregando(true)
    supabase.from('perfis').select('*').eq('id', session.user.id).single()
      .then(({ data }) => { setPerfil(data as Perfil); setCarregando(false) })
  }, [session])

  const gestao = perfil?.papel === 'admin' || perfil?.papel === 'secretaria'
  return <AuthCtx.Provider value={{ session, perfil, carregando, gestao }}>{children}</AuthCtx.Provider>
}

export const useAuth = () => useContext(AuthCtx)
