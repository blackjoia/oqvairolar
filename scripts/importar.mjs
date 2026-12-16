// Cadastra os eventos dos arquivos em eventos-novos/*.json (roda na publicação).
// Cada evento entra uma vez só (marca em importados/{id}): editar ou apagar no painel fica valendo.
// Para corrigir um evento já importado, aumente o "rev" dele no arquivo: os campos do arquivo são gravados por cima.
import { initializeApp, applicationDefault } from 'firebase-admin/app'
import { getFirestore, Timestamp, FieldValue } from 'firebase-admin/firestore'
import { readdirSync, readFileSync } from 'node:fs'

initializeApp({ credential: applicationDefault(), projectId: 'oquevairolar-b0129' })
const db = getFirestore()
const pasta = new URL('../eventos-novos/', import.meta.url)
let novos = 0
for (const arq of readdirSync(pasta).filter((f) => f.endsWith('.json'))) {
  const { comum = {}, eventos = [], remover = [] } = JSON.parse(readFileSync(new URL(arq, pasta), 'utf8'))
  // "remover": ids de eventos de teste ou errados que devem sair do site
  for (const id of remover) {
    const ref = db.collection('eventos').doc(id)
    if ((await ref.get()).exists) { await ref.delete(); console.log('removido:', id) }
  }
  for (const { id, ...e } of eventos) {
    const ref = db.collection('eventos').doc(id), marca = db.collection('importados').doc(id)
    const { rev = 1, ...resto } = e
    const m = await marca.get()
    if (m.exists && (m.data().rev || 1) >= rev) continue
    if (m.exists && !(await ref.get()).exists) continue // apagado no painel: não volta
    const d = { ...comum, ...resto }
    // numa correção (rev) sem inicio/fim, mantém as datas que já estão gravadas
    const datas = {}
    if (d.inicio) datas.inicio = Timestamp.fromDate(new Date(d.inicio))
    if (!m.exists || 'fim' in d) datas.fim = d.fim ? Timestamp.fromDate(new Date(d.fim)) : null
    await ref.set({ ...d, ...datas, ...(m.exists ? {} : { criadoEm: FieldValue.serverTimestamp() }), atualizadoEm: FieldValue.serverTimestamp() }, { merge: true })
    await marca.set({ em: FieldValue.serverTimestamp(), arquivo: arq, rev })
    novos++; console.log(m.exists ? 'atualizado:' : 'novo:', id)
  }
}
console.log(`${novos} evento(s) novo(s)`)
