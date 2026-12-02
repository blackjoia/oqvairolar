// Só leitura e SEM dados pessoais (o repositório é público): contagens de "Eu vou" num evento
// e comparação das contas do Firebase Auth com a coleção usuarios (que é o que o painel conta).
import { initializeApp, applicationDefault } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { getAuth } from 'firebase-admin/auth'
import fs from 'node:fs'
initializeApp({ credential: applicationDefault(), projectId: 'oquevairolar-b0129' })
const db = getFirestore(), auth = getAuth()
const BUSCA = (process.env.BUSCA || 'cresol').toLowerCase()
const sp = (d) => d ? d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }) : '?'
const evs = (await db.collection('eventos').get()).docs.map((d) => ({ id: d.id, ...d.data() }))
  .filter((e) => `${e.titulo} ${e.localNome || ''}`.toLowerCase().includes(BUSCA))
let out = `# Contagens · busca "${BUSCA}" · ${sp(new Date())}\n`
for (const e of evs) {
  const pres = (await db.collection('presencas').where('eventoId', '==', e.id).get()).docs.map((d) => d.data())
  const vou = pres.filter((p) => p.tipo === 'vou')
  out += `\n## ${e.titulo} (${e.id})\n- status ${e.status} · contador vao=${e.vao ?? 0}\n- Eu vou: ${vou.length} (com conta: ${vou.filter((p) => p.uid).length}, perfil público: ${vou.filter((p) => p.perfil).length}) · Interesse: ${pres.filter((p) => p.tipo === 'interesse').length}\n`
}
const docsU = new Set((await db.collection('usuarios').get()).docs.map((d) => d.id))
const authU = []
try { let tok; do { const r = await auth.listUsers(1000, tok); authU.push(...r.users); tok = r.pageToken } while (tok) } catch (e) { out += `\n(Sem permissão para listar o Firebase Auth: ${e.code})\n` }
const ids = new Set(authU.map((u) => u.uid))
const uidsPres = new Set((await db.collection('presencas').get()).docs.map((d) => d.data().uid).filter(Boolean))
out += `\n## Contas\n- Coleção usuarios (número do painel): ${docsU.size}\n- Contas que marcaram algo (uid em presencas): ${uidsPres.size}, sem documento em usuarios: ${[...uidsPres].filter((u) => !docsU.has(u)).length}\n`
if (authU.length) out += `- Firebase Auth: ${authU.length} · no Auth sem documento em usuarios: ${authU.filter((u) => !docsU.has(u.uid)).length} · em usuarios sem Auth: ${[...docsU].filter((id) => !ids.has(id)).length}\n`
fs.writeFileSync('quem-vai.md', out); console.log(out)
