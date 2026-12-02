import { useSyncExternalStore } from 'react'

// Relógio próprio do app: "agora" vem da hora do servidor, não do relógio do aparelho.
// Se o celular ou o PC estiver com a data errada (ex.: parado em 27/11), a agenda continua certa.
//
// Como funciona: pede um arquivo pequeno ao nosso próprio site e lê o cabeçalho "Date" da resposta
// (hora oficial do servidor). Guarda a diferença entre servidor e aparelho e soma em todo "agora".
// Plano B: se o servidor não responder (sem internet), usa a última diferença medida neste aparelho.
// Plano C: sem nenhuma medição, usa o aparelho, mas nunca antes do dia em que esta versão do site foi publicada.

const CHAVE = 'relogio-servidor'
const VALIDADE_SALVO = 30 * 86400000 // diferença salva vale por 30 dias
const RESINCRONIZAR = 15 * 60000 // ao voltar para o app, mede de novo se faz mais de 15 min
/* global __PUBLICADO_EM__ */
const MINIMO = typeof __PUBLICADO_EM__ !== 'undefined' ? Date.parse(__PUBLICADO_EM__) || 0 : 0

let diff = 0 // servidor - aparelho, em ms
let fonte = 'aparelho' // 'servidor' | 'salvo' | 'aparelho'
let medidoEm = 0 // Date.now() do aparelho na última medição
let versao = 0
const ouvintes = new Set()

try {
  const s = JSON.parse(localStorage.getItem(CHAVE) || 'null')
  if (s && Number.isFinite(s.diff) && Math.abs(Date.now() + s.diff - s.em) < VALIDADE_SALVO) { diff = s.diff; fonte = 'salvo' }
} catch {}

export const agoraMs = () => Math.max(Date.now() + diff, MINIMO)
export const agora = () => new Date(agoraMs())
export const infoRelogio = () => ({ fonte, diff, aparelho: new Date(), app: agora() })

function avisar() { versao++; ouvintes.forEach((f) => f()) }
export function ouvirRelogio(f) { ouvintes.add(f); return () => ouvintes.delete(f) }
export const versaoRelogio = () => versao

async function medir() {
  const t0 = Date.now()
  // O "?r=" e o no-store garantem resposta nova do servidor, não de cache.
  const r = await fetch(`/manifest.webmanifest?r=${t0}`, { method: 'HEAD', cache: 'no-store' })
  const t1 = Date.now()
  const data = Date.parse(r.headers.get('date') || '')
  if (!Number.isFinite(data)) throw new Error('sem cabeçalho Date')
  // O cabeçalho vem sem milissegundos (em média meio segundo atrás) e leva metade da viagem para chegar.
  return data + 500 - (t0 + t1) / 2
}

let emAndamento = null
export function sincronizar() {
  if (emAndamento) return emAndamento
  emAndamento = (async () => {
    try {
      const novo = await medir()
      medidoEm = Date.now()
      const mudou = Math.abs(novo - diff) > 30000 || fonte === 'aparelho'
      diff = novo; fonte = 'servidor'
      try { localStorage.setItem(CHAVE, JSON.stringify({ diff, em: Date.now() + diff })) } catch {}
      if (mudou) avisar()
    } catch {
      // Sem resposta: fica com a diferença salva (plano B) ou com o aparelho (plano C).
    } finally { emAndamento = null }
  })()
  return emAndamento
}

// Espera a primeira medição, mas no máximo alguns instantes, para não atrasar a agenda.
let primeira = null
export function relogioPronto(limite = 1500) {
  if (fonte === 'servidor') return Promise.resolve()
  primeira ||= sincronizar()
  return Promise.race([primeira, new Promise((ok) => setTimeout(ok, limite))])
}

if (typeof window !== 'undefined') {
  primeira = sincronizar()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - medidoEm > RESINCRONIZAR) sincronizar()
  })
  // Se alguém acerta o relógio do aparelho com o app aberto, a diferença muda; mede de novo de tempos em tempos.
  setInterval(() => { if (document.visibilityState === 'visible') sincronizar() }, 30 * 60000)
}

// Para telas React: redesenha quando a hora do servidor chega e muda o "agora".
export const useRelogio = () => useSyncExternalStore(ouvirRelogio, versaoRelogio)
