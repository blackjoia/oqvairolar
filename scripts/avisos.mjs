// Envia os avisos que o admin escreveu no painel (/admin/avisos). Roda junto com a publicação (a cada 10 minutos).
// Cada aviso em envios/{id} sai uma vez só: o robô "pega" o aviso numa transação antes de mandar.
import { initializeApp, applicationDefault, getApps } from 'firebase-admin/app'
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore'
import { getMessaging } from 'firebase-admin/messaging'

if (!getApps().length) initializeApp({ credential: applicationDefault(), projectId: 'oquevairolar-b0129' })
const db = getFirestore(), fcm = getMessaging()
const SITE = 'https://oquevairolar.com.br'
const VENCIDO = ['messaging/registration-token-not-registered', 'messaging/invalid-argument', 'messaging/invalid-registration-token']
const agora = Date.now()

const comOrigem = (url) => { const u = new URL(url || '/', SITE); u.searchParams.set('o', 'aviso'); return u.pathname + u.search }

const fila = await db.collection('envios').where('status', '==', 'pendente').get()
for (const d of fila.docs) {
  // Pega o aviso (se outra execução já pegou, pula)
  const pegou = await db.runTransaction(async (t) => {
    const s = await t.get(d.ref)
    if (s.data()?.status !== 'pendente') return false
    const criado = s.data().criadoEm?.toMillis?.() || agora
    t.update(d.ref, { status: agora - criado > 24 * 3600000 ? 'expirado' : 'enviando' })
    return agora - criado <= 24 * 3600000
  })
  if (!pegou) continue
  const a = d.data()

  // Para quem vai: teste = aparelhos do painel admin de quem escreveu; senão, os inscritos (filtrando a cidade, se tiver).
  const alvos = [] // { token, ref }
  if (a.teste) {
    const ap = await db.doc(`avisosAdmin/${a.por}`).get()
    for (const token of (ap.exists ? ap.data().tokens : []) || []) alvos.push({ token, ref: null })
  } else {
    let q = db.collection('inscritos')
    if (a.cidade) q = q.where('cidade', '==', a.cidade)
    const s = await q.get()
    const vistos = new Set()
    for (const x of s.docs) { const t = x.data().token; if (t && !vistos.has(t)) { vistos.add(t); alvos.push({ token: t, ref: x.ref }) } }
  }

  const url = comOrigem(a.url)
  let enviados = 0, falhas = 0
  for (let i = 0; i < alvos.length; i += 500) {
    const lote = alvos.slice(i, i + 500)
    const r = await fcm.sendEach(lote.map(({ token }) => ({
      token,
      webpush: {
        headers: { TTL: '86400', Urgency: 'normal' },
        data: { titulo: a.titulo, corpo: a.corpo, url, tag: `aviso-${d.id}` },
        fcmOptions: { link: SITE + url },
      },
    })))
    r.responses.forEach((res, j) => {
      if (res.success) return enviados++
      falhas++
      const code = res.error?.code
      if (VENCIDO.includes(code) && lote[j].ref) lote[j].ref.delete().catch(() => {})
      else console.warn('aviso falhou', code || res.error?.message)
    })
  }
  await d.ref.update({ status: 'enviado', enviados, falhas, enviadoEm: FieldValue.serverTimestamp() })
  console.log(`Aviso "${a.titulo}"${a.teste ? ' (teste)' : ''}: ${enviados} entregues, ${falhas} falharam.`)
}
if (!fila.size) console.log('Avisos: nenhum na fila.')
// Inscrições sem renovar há mais de 120 dias: o aparelho provavelmente não existe mais.
const velhos = await db.collection('inscritos').where('em', '<', Timestamp.fromMillis(agora - 120 * 86400000)).limit(200).get()
await Promise.all(velhos.docs.map((v) => v.ref.delete()))
// Quem desligou os avisos (endereço vazio): apaga.
const desligados = await db.collection('inscritos').where('token', '==', '').limit(200).get()
await Promise.all(desligados.docs.map((v) => v.ref.delete()))
