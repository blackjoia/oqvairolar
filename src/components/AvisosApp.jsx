import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { BellRing, X } from 'lucide-react'
import { appInstalado } from './InstalarApp'
import { avisosLigados, ligarAvisos, renovarAvisos } from '../lib/avisos'

// Convite para receber os avisos do O Que Vai Rolar. Só aparece no app instalado,
// a partir da 2ª vez que a pessoa abre o app (nunca na primeira), e some por 30 dias se ela fechar.
const ABERTURAS = 'appAberturas'
const FECHADO = 'avisosFechadoEm'
const ler = (k) => { try { return localStorage.getItem(k) } catch { return null } }
const gravar = (k, v) => { try { localStorage.setItem(k, v) } catch {} }

function contarAbertura() {
  try {
    if (sessionStorage.getItem(ABERTURAS)) return Number(ler(ABERTURAS) || 0)
    sessionStorage.setItem(ABERTURAS, '1')
    const n = Number(ler(ABERTURAS) || 0) + 1; gravar(ABERTURAS, String(n)); return n
  } catch { return 0 }
}

export default function AvisosApp() {
  const { pathname } = useLocation()
  const [aberto, setAberto] = useState(false)
  const [estado, setEstado] = useState('')

  useEffect(() => {
    if (!appInstalado() || typeof Notification === 'undefined') return
    renovarAvisos()
    const n = contarAbertura()
    if (avisosLigados() || Notification.permission === 'denied') return
    if (Date.now() - Number(ler(FECHADO) || 0) < 30 * 86400000) return
    if (n < 2 || pathname.startsWith('/admin')) return
    const t = setTimeout(() => setAberto(true), 6000)
    return () => clearTimeout(t)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  if (!aberto) return null
  const fechar = () => { setAberto(false); gravar(FECHADO, String(Date.now())) }
  const ligar = async () => {
    setEstado('ativando')
    try { await ligarAvisos(); setEstado('ok'); setTimeout(() => setAberto(false), 2500) }
    catch (x) { setEstado(x.message || 'Não deu para ativar agora.') }
  }
  return (
    <div className="fixed inset-x-0 bottom-0 z-50 p-3 sm:bottom-4 sm:left-auto sm:right-4 sm:max-w-sm" role="dialog" aria-label="Receber avisos">
      <div className="flex gap-3 rounded-2xl border border-line bg-surface p-4 shadow-2xl">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-brand text-on-brand"><BellRing className="size-6" aria-hidden /></span>
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-display text-lg uppercase leading-tight">Quer saber primeiro?</p>
          <p className="text-muted">A gente avisa quando sair a agenda do fim de semana e quando rolar algo que vale a pena. Poucos avisos, sem spam.</p>
          {estado === 'ok' ? <p className="mt-3 font-semibold text-brand-ink">Pronto, avisos ligados!</p>
            : <button onClick={ligar} disabled={estado === 'ativando'} className="btn-accent mt-3 w-full py-2.5"><BellRing className="size-4" aria-hidden /> {estado === 'ativando' ? 'Ativando…' : 'Quero receber'}</button>}
          {estado && estado !== 'ok' && estado !== 'ativando' && <p role="alert" className="mt-2 font-semibold text-danger">{estado}</p>}
        </div>
        <button onClick={fechar} aria-label="Agora não" className="-mr-1 -mt-1 grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2"><X className="size-5" /></button>
      </div>
    </div>
  )
}
