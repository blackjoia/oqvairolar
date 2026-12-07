// Amigos entre contas do Google. Coleção amizades/{uidA_uidB} (uids em ordem):
// { uids: [a, b], de, para, status: 'pendente' | 'aceita', em, aceitaEm }.
import {
  doc, getDoc, setDoc, updateDoc, deleteDoc, collection, query, where, getDocs, limit, serverTimestamp,
} from 'firebase/firestore/lite'
import { db } from './firebase'
import { clique } from './visitas'
import { buscarUsuario, normalizar } from './social'

export const idAmizade = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`)
export const outro = (a, eu) => a.uids.find((u) => u !== eu)

// Todas as amizades e pedidos da pessoa, separados.
export async function minhasAmizades(uid) {
  const snap = await getDocs(query(collection(db, 'amizades'), where('uids', 'array-contains', uid)))
  const todas = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
  return {
    amigos: todas.filter((a) => a.status === 'aceita').map((a) => outro(a, uid)),
    recebidos: todas.filter((a) => a.status === 'pendente' && a.para === uid).map((a) => a.de),
    enviados: todas.filter((a) => a.status === 'pendente' && a.de === uid).map((a) => a.para),
  }
}

// Situação com uma pessoa: null, 'enviado', 'recebido' ou 'amigos'.
export async function situacaoCom(eu, uid) {
  const s = await getDoc(doc(db, 'amizades', idAmizade(eu, uid))).catch(() => null)
  if (!s?.exists()) return null
  const a = s.data()
  if (a.status === 'aceita') return 'amigos'
  return a.de === eu ? 'enviado' : 'recebido'
}

export async function pedirAmizade(eu, uid) {
  const uids = [eu, uid].sort()
  await setDoc(doc(db, 'amizades', uids.join('_')), { uids, de: eu, para: uid, status: 'pendente', em: serverTimestamp() })
  clique('pedir-amizade')
}
export async function aceitarAmizade(eu, uid) {
  await updateDoc(doc(db, 'amizades', idAmizade(eu, uid)), { status: 'aceita', aceitaEm: serverTimestamp() })
  clique('aceitar-amizade')
}
// Recusar, cancelar o pedido ou desfazer a amizade.
export const desfazerAmizade = (eu, uid) => deleteDoc(doc(db, 'amizades', idAmizade(eu, uid)))

export async function perfisDe(uids) {
  const us = await Promise.all(uids.map(buscarUsuario))
  return us.filter(Boolean)
}

// Busca por qualquer parte do nome (nome, sobrenome ou apelido) entre quem tem perfil aberto.
// Cada perfil guarda "palavras": os começos de cada palavra do nome (ver palavrasDoNome em social.js).
export async function buscarPessoas(texto, eu) {
  const termos = normalizar(texto).split(' ').filter((t) => t.length >= 2)
  if (!termos.length) return []
  const [primeiro, ...resto] = termos.sort((a, b) => b.length - a.length)
  const snap = await getDocs(query(collection(db, 'usuarios'), where('publico', '==', true), where('palavras', 'array-contains', primeiro.slice(0, 12)), limit(30)))
  return snap.docs.map((d) => ({ uid: d.id, ...d.data() }))
    .filter((u) => u.uid !== eu && resto.every((t) => (u.palavras || []).includes(t.slice(0, 12)) || (u.busca || '').includes(t)))
    .slice(0, 12)
}

// ---------- convite de amizade pelo link (WhatsApp) ----------
// Quem convida grava convitesAmizade/{codigo}. Quem entra pelo link /u/{uid}?c={codigo} vira amigo direto
// (as regras conferem que o código é mesmo de quem convidou). Se não der, vira um pedido normal.
const novoCodigo = () => {
  const a = new Uint8Array(12); crypto.getRandomValues(a)
  return Array.from(a, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 20)
}
export function linkConvite(usuario) {
  const codigo = novoCodigo()
  setDoc(doc(db, 'convitesAmizade', codigo), { de: usuario.uid, em: serverTimestamp() }).catch((e) => console.warn('convite', e))
  return `${location.origin}/u/${usuario.uid}?o=convite-amigo&c=${codigo}`
}
// Abre o compartilhar do celular (ou copia). Devolve 'compartilhado' | 'copiado' | 'whatsapp' | 'cancelado'.
export async function compartilharConvite(usuario, onde = 'amigos') {
  const texto = `Bora ser amigos no O Que Vai Rolar? A gente vê em quais rolês o outro vai: ${linkConvite(usuario)}`
  clique('convidar-amigo', onde)
  if (navigator.share) { try { await navigator.share({ title: 'O Que Vai Rolar?', text: texto }); return 'compartilhado' } catch { return 'cancelado' } }
  try { await navigator.clipboard.writeText(texto); return 'copiado' }
  catch { window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank'); return 'whatsapp' }
}
// Quem chegou pelo link: vira amigo de quem convidou. Devolve a situação final.
export async function aceitarConvite(eu, uid, codigo) {
  if (!eu || !uid || eu === uid) return null
  const sit = await situacaoCom(eu, uid)
  if (sit === 'amigos') return 'amigos'
  if (sit === 'recebido') { await aceitarAmizade(eu, uid); return 'amigos' }
  if (sit === 'enviado') await desfazerAmizade(eu, uid).catch(() => {})
  const uids = [eu, uid].sort()
  try {
    await setDoc(doc(db, 'amizades', uids.join('_')), { uids, de: eu, para: uid, status: 'aceita', convite: String(codigo).slice(0, 40), em: serverTimestamp(), aceitaEm: serverTimestamp() })
    clique('aceitar-convite-amigo')
    return 'amigos'
  } catch (e) {
    console.warn('convite', e)
    await pedirAmizade(eu, uid)
    return 'enviado'
  }
}

// ---------- eventos que a pessoa abriu (para as sugestões de amigos; ninguém lê, só o robô) ----------
export function anotarVisto(uid, eventoId) {
  if (!uid || !eventoId) return
  const chave = `oqv-visto-${eventoId}`
  try { if (sessionStorage.getItem(chave)) return; sessionStorage.setItem(chave, '1') } catch {}
  setDoc(doc(db, 'vistos', `${eventoId}_${uid}`), { eventoId, uid, em: serverTimestamp() }).catch(() => {})
}

// Eventos que os amigos marcaram "Eu vou": { eventoId: [uid, ...] }.
export async function eventosDosAmigos(amigos) {
  const mapa = {}
  for (let i = 0; i < amigos.length; i += 30) {
    const snap = await getDocs(query(collection(db, 'presencas'), where('uid', 'in', amigos.slice(i, i + 30)), where('tipo', '==', 'vou'))).catch(() => null)
    snap?.docs.forEach((d) => { const p = d.data(); (mapa[p.eventoId] ||= []).push(p.uid) })
  }
  return mapa
}

// ---------- "Bora?": convidar amigos para um evento ----------
const idConvite = (eventoId, de, para) => `${eventoId}_${de}_${para}`
export async function convidar(eventoId, eu, amigos) {
  await Promise.all(amigos.map((uid) => setDoc(doc(db, 'convites', idConvite(eventoId, eu, uid)), { eventoId, de: eu, para: uid, visto: false, em: serverTimestamp() })))
  clique('bora', eventoId)
}
// Quem eu já chamei para este evento.
export async function jaConvidei(eventoId, eu) {
  const snap = await getDocs(query(collection(db, 'convites'), where('de', '==', eu), where('eventoId', '==', eventoId))).catch(() => null)
  return (snap?.docs || []).map((d) => d.data().para)
}
// Convites que recebi: [{ eventoId, de, visto, id }]
export async function convitesRecebidos(eu) {
  const snap = await getDocs(query(collection(db, 'convites'), where('para', '==', eu)))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}
export const marcarConviteVisto = (id) => updateDoc(doc(db, 'convites', id), { visto: true })
export const apagarConvite = (id) => deleteDoc(doc(db, 'convites', id))

// ---------- sugestões "Talvez você conheça" (montado pelo robô em sugestoes/{uid}) ----------
// Cada item: { uid, nome, foto, emComum, amigosEmComum, motivo }.
export async function sugestoes(eu, excluir = []) {
  const s = await getDoc(doc(db, 'sugestoes', eu)).catch(() => null)
  const fora = new Set(excluir)
  return (s?.exists() ? s.data().lista || [] : []).filter((u) => !fora.has(u.uid))
}
