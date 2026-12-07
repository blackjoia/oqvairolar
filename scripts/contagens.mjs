// Números que aparecem nos cards da agenda. Roda a cada 10 minutos (publicar) e na versão de teste.
// Para cada evento publicado das próximas 2 semanas grava:
//   vao        quantas pessoas marcaram "Eu vou"
//   vao24      quantas marcaram nas últimas 24 horas (selo "Bombando")
//   acessos7   quantas pessoas diferentes abriram o evento nos últimos 7 dias ("Em alta na semana")
//   acessos24  o mesmo nas últimas 24 horas
//   interesse  quantas marcaram "Tenho interesse"
//   rostos     sempre vazio: rosto e nome em "quem vai" são só de amigos (o site busca os amigos de cada um)
// As marcações de cada pessoa são privadas (só ela e os amigos leem); no evento ficam só os números.
// Também monta sugestoes/{uid} ("Talvez você conheça"): quem marcou Eu vou nos mesmos rolês, com perfil aberto.
import { initializeApp, applicationDefault } from 'firebase-admin/app'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'

initializeApp({ credential: applicationDefault(), projectId: 'oquevairolar-b0129' })
const db = getFirestore()
const agora = Date.now()
const H = 3600000

// Acessos: uma leitura só das visitas da semana, agrupadas por evento (pessoas diferentes, não recarregamentos)
const vis = await db.collection('visitas').where('em', '>=', Timestamp.fromMillis(agora - 7 * 24 * H)).get()
const acessos = new Map() // eventoId -> { semana:Set, dia:Set }
for (const d of vis.docs) {
  const v = d.data()
  if (v.tipo !== 'pagina' || !v.eventoId) continue
  const a = acessos.get(v.eventoId) || { semana: new Set(), dia: new Set() }
  a.semana.add(v.visitante)
  if (v.em && v.em.toMillis() >= agora - 24 * H) a.dia.add(v.visitante)
  acessos.set(v.eventoId, a)
}

const perfis = new Map()
async function perfil(uid) {
  if (!perfis.has(uid)) {
    const u = await db.doc(`usuarios/${uid}`).get()
    perfis.set(uid, u.exists && u.data().publico ? u.data() : null)
  }
  return perfis.get(uid)
}

const proximos = await db.collection('eventos')
  .where('inicio', '>=', Timestamp.fromMillis(agora - 6 * H))
  .where('inicio', '<=', Timestamp.fromMillis(agora + 14 * 24 * H)).get()

let mudados = 0
for (const d of proximos.docs) {
  const e = d.data()
  if (e.status !== 'publicado') continue
  const pres = await db.collection('presencas').where('eventoId', '==', d.id).get()
  const vou = pres.docs.map((p) => p.data()).filter((p) => p.tipo === 'vou')
    .sort((a, b) => (b.em?.toMillis?.() || 0) - (a.em?.toMillis?.() || 0))
  const rostos = []
  const interesse = pres.docs.filter((p) => p.data().tipo === 'interesse').length
  const a = acessos.get(d.id)
  const novo = {
    vao: vou.length,
    vao24: vou.filter((p) => (p.em?.toMillis?.() || 0) >= agora - 24 * H).length,
    acessos7: a ? a.semana.size : 0,
    acessos24: a ? a.dia.size : 0,
    interesse,
    rostos,
  }
  const velho = { vao: e.vao || 0, vao24: e.vao24 || 0, acessos7: e.acessos7 || 0, acessos24: e.acessos24 || 0, interesse: e.interesse || 0, rostos: e.rostos || [] }
  if (JSON.stringify(novo) !== JSON.stringify(velho)) { await d.ref.update(novo); mudados++ }
}
console.log(`Contagens: ${mudados} eventos atualizados de ${proximos.size}; ${vis.size} visitas lidas.`)

// ---------- sugestões de amigos ("Talvez você conheça") ----------
// Pontos entre duas contas (só entra quem tem perfil aberto e ainda não é amigo nem tem pedido):
//   Eu vou no mesmo rolê 3 · Tenho interesse (ou um vai, outro tem interesse) 2 · abriram o mesmo evento 1
//   amigo em comum 2 · seguem o mesmo bar/banda 1 · gosto parecido (mesmos locais e categorias dos eventos abertos) até 2
// Nunca diz qual evento: só o motivo geral.
const SINAL = { vou: 3, interesse: 2, visto: 1 }
const porEvento = new Map() // eventoId -> Map(uid -> peso mais forte)
const marcar = (ev, uid, peso) => {
  if (!ev || !uid) return
  if (!porEvento.has(ev)) porEvento.set(ev, new Map())
  const m = porEvento.get(ev); m.set(uid, Math.max(m.get(uid) || 0, peso))
}
for (const d of (await db.collection('presencas').get()).docs) {
  const p = d.data()
  if (p.uid) marcar(p.eventoId, p.uid, SINAL[p.tipo] || 0)
}
const vistos = await db.collection('vistos').where('em', '>=', Timestamp.fromMillis(agora - 120 * 24 * H)).get().catch(() => ({ docs: [] }))
for (const d of vistos.docs) { const v = d.data(); marcar(v.eventoId, v.uid, SINAL.visto) }

// Gosto de cada conta: locais e categorias dos eventos que abriu ou marcou.
const infoEv = new Map()
for (const id of porEvento.keys()) {
  const e = (await db.doc(`eventos/${id}`).get()).data()
  if (e) infoEv.set(id, { local: (e.localNome || '').toLowerCase().trim(), cat: e.categoria || '' })
}
const gosto = new Map() // uid -> { locais:Set, cats:Map(cat -> n) }
for (const [ev, m] of porEvento) {
  const i = infoEv.get(ev); if (!i) continue
  for (const uid of m.keys()) {
    if (!gosto.has(uid)) gosto.set(uid, { locais: new Set(), cats: new Map() })
    const g = gosto.get(uid)
    if (i.local) g.locais.add(i.local)
    if (i.cat) g.cats.set(i.cat, (g.cats.get(i.cat) || 0) + 1)
  }
}

const ligados = new Map() // uid -> Set de uids com amizade ou pedido
const amigosDe = new Map() // uid -> Set de amigos (aceita)
const add = (mapa, a, b) => { if (!mapa.has(a)) mapa.set(a, new Set()); mapa.get(a).add(b) }
for (const d of (await db.collection('amizades').get()).docs) {
  const x = d.data(); const [a, b] = x.uids || []
  if (!a || !b) continue
  add(ligados, a, b); add(ligados, b, a)
  if (x.status === 'aceita') { add(amigosDe, a, b); add(amigosDe, b, a) }
}
const segue = new Map() // uid -> Set de slugs
const porSlug = new Map() // slug -> quantos seguem
for (const d of (await db.collection('seguidores').get()).docs) {
  const x = d.data(); if (!x.uid || !x.slug) continue
  add(segue, x.uid, x.slug); porSlug.set(x.slug, (porSlug.get(x.slug) || 0) + 1)
}
// Só o número de seguidores fica aberto ao público (a lista de quem segue não).
{
  const antes = new Map((await db.collection('contagemSeguidores').get()).docs.map((d) => [d.id, d.data().n]))
  let mudou = 0
  for (const [slug, n] of porSlug) if (antes.get(slug) !== n) { await db.doc(`contagemSeguidores/${slug}`).set({ n, em: Timestamp.now() }); mudou++ }
  for (const slug of antes.keys()) if (!porSlug.has(slug)) { await db.doc(`contagemSeguidores/${slug}`).delete(); mudou++ }
  console.log(`Contagem de seguidores: ${porSlug.size} páginas, ${mudou} atualizadas.`)
}

const contas = new Set([...gosto.keys(), ...amigosDe.keys(), ...segue.keys()])
const pares = new Map() // uid -> Map(outro -> { pts, roles, vistos, amigos, bares, gosto })
const par = (a, b) => {
  if (!pares.has(a)) pares.set(a, new Map())
  const m = pares.get(a)
  if (!m.has(b)) m.set(b, { pts: 0, roles: 0, vistos: 0, amigos: 0, bares: 0, gosto: 0 })
  return m.get(b)
}
for (const m of porEvento.values()) {
  const l = [...m]
  for (const [a, pa] of l) for (const [b, pb] of l) {
    if (a === b) continue
    const peso = Math.min(pa, pb), r = par(a, b)
    r.pts += peso
    if (peso >= 2) r.roles++; else r.vistos++
  }
}
for (const [a, fs] of amigosDe) for (const f of fs) for (const b of amigosDe.get(f) || []) {
  if (b !== a && !fs.has(b)) { const r = par(a, b); r.pts += 2; r.amigos++ }
}
const lista = [...contas]
for (const a of lista) for (const b of lista) {
  if (a === b) continue
  const sa = segue.get(a), sb = segue.get(b)
  if (sa && sb) { const n = [...sa].filter((x) => sb.has(x)).length; if (n) { const r = par(a, b); r.pts += n; r.bares += n } }
  const ga = gosto.get(a), gb = gosto.get(b)
  if (ga && gb) {
    const locais = [...ga.locais].filter((x) => gb.locais.has(x)).length
    const cats = [...ga.cats.keys()].filter((c) => gb.cats.has(c)).length
    const g = Math.min(2, locais * 0.5 + cats * 0.25)
    if (g >= 0.5) { const r = par(a, b); r.pts += g; r.gosto = g }
  }
}
const motivo = (r) => r.amigos ? (r.amigos === 1 ? '1 amigo em comum' : `${r.amigos} amigos em comum`)
  : r.roles ? (r.roles === 1 ? '1 rolê em comum' : `${r.roles} rolês em comum`)
  : r.vistos ? 'Curte os mesmos rolês'
  : r.bares ? 'Segue os mesmos bares'
  : 'Gosto parecido para rolê'

let sugeridos = 0
for (const uid of new Set([...contas, ...pares.keys()])) {
  const fora = ligados.get(uid) || new Set()
  const top = [...(pares.get(uid) || [])].filter(([o, r]) => !fora.has(o) && r.pts >= 1).sort((a, b) => b[1].pts - a[1].pts).slice(0, 24)
  const out = []
  for (const [o, r] of top) {
    if (out.length >= 12) break
    const u = await perfil(o)
    if (u) out.push({ uid: o, nome: (u.nome || '').slice(0, 60), foto: (u.foto || '').slice(0, 500), emComum: r.roles, amigosEmComum: r.amigos, motivo: motivo(r) })
  }
  const ref = db.doc(`sugestoes/${uid}`)
  const velho = (await ref.get()).data()?.lista || []
  if (JSON.stringify(velho) !== JSON.stringify(out)) { await ref.set({ lista: out, em: Timestamp.now() }); sugeridos++ }
}
console.log(`Sugestões de amigos: ${sugeridos} contas atualizadas; ${vistos.docs.length} eventos abertos por contas.`)
