// Avisos do O Que Vai Rolar: notificações que o admin escreve e envia na hora que quiser (painel > Avisos).
// Quem aceita fica em inscritos/{visitante} com o endereço de entrega do aparelho e a cidade preferida.
import { doc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore/lite'
import { db } from './firebase'
import { clique } from './visitas'

const CHAVE = 'avisosLigados'
const RENOVADO = 'avisosRenovadoEm'
const ler = (k) => { try { return localStorage.getItem(k) } catch { return null } }
const gravar = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch {} }

function visitante() {
  try { let v = localStorage.getItem('vid'); if (!v) { v = Math.random().toString(36).slice(2, 12); localStorage.setItem('vid', v) } return v } catch { return null }
}
const cidade = () => { const c = ler('cidadePreferida'); return c && c !== 'todas' ? c.slice(0, 60) : '' }
const plataforma = () => (/iphone|ipad|ipod/i.test(navigator.userAgent) ? 'ios' : /android/i.test(navigator.userAgent) ? 'android' : 'outro')

export const avisosLigados = () => ler(CHAVE) === '1' && typeof Notification !== 'undefined' && Notification.permission === 'granted'

async function salvar(token) {
  const v = visitante(); if (!v) throw new Error('Não deu para ativar neste navegador.')
  await setDoc(doc(db, 'inscritos', v), { token, cidade: cidade(), plataforma: plataforma(), em: serverTimestamp() })
  gravar(CHAVE, '1'); gravar(RENOVADO, String(Date.now()))
}

export async function ligarAvisos() {
  const { obterToken } = await import('./lembrete')
  await salvar(await obterToken())
  clique('avisos-ligar')
}

export async function desligarAvisos() {
  gravar(CHAVE, null)
  const v = visitante()
  if (v) await deleteDoc(doc(db, 'inscritos', v)).catch(() => {})
  clique('avisos-desligar')
}

// O endereço do aparelho muda de tempos em tempos: renova uma vez por semana (e quando a cidade muda).
export async function renovarAvisos() {
  if (!avisosLigados()) return
  const ultima = Number(ler(RENOVADO) || 0)
  if (Date.now() - ultima < 7 * 86400000 && ler('avisosCidade') === cidade()) return
  try {
    const { obterToken } = await import('./lembrete')
    await salvar(await obterToken())
    gravar('avisosCidade', cidade())
  } catch (x) { console.warn('avisos', x) }
}
