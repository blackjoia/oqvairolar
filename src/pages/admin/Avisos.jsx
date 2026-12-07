import { useEffect, useState } from 'react'
import { addDoc, collection, getCountFromServer, getDocs, limit, orderBy, query, serverTimestamp, where } from 'firebase/firestore'
import { db } from '../../lib/firebase'
import { useAuth } from '../../lib/auth'
import { CIDADES } from '../../lib/constantes'
import { listarPublicados, slugify } from '../../lib/eventos'
import { diaSemana, diaMes, mesCurto, horaDe } from '../../lib/datas'
import { BellRing, Send, FlaskConical, Smartphone } from 'lucide-react'

// Avisos: o admin escreve e envia uma notificação para quem ligou os avisos no app.
// O envio entra numa fila (coleção envios) e o robô do site (scripts/avisos.mjs) manda em até uns 10 minutos.
const MAX_TITULO = 60, MAX_TEXTO = 160
const VAZIO = { titulo: '', corpo: '', destino: 'inicio', evento: '', local: '', link: '', cidade: '' }

// Aceita caminho do site (/evento/abc) ou endereço completo do oquevairolar.com.br.
function limparLink(v) {
  const t = (v || '').trim()
  if (!t) return '/'
  try {
    const u = new URL(t, 'https://oquevairolar.com.br')
    if (!/(^|\.)oquevairolar\.com\.br$/.test(u.hostname)) return null
    return (u.pathname + u.search).slice(0, 300)
  } catch { return null }
}

const DESTINOS = [
  { v: 'inicio', nome: 'Início do app (agenda)' },
  { v: 'semana', nome: 'Agenda da semana' },
  { v: 'evento', nome: 'Um evento' },
  { v: 'local', nome: 'Página de um bar ou local' },
  { v: 'divulgar', nome: 'Divulgar evento (formulário)' },
  { v: 'outro', nome: 'Outro link do site' },
]
function caminho(f) {
  if (f.destino === 'semana') return '/semana'
  if (f.destino === 'divulgar') return '/divulgar'
  if (f.destino === 'evento') return f.evento ? `/evento/${f.evento}` : null
  if (f.destino === 'local') return f.local ? `/local/${f.local}` : null
  if (f.destino === 'outro') return f.link.trim() ? limparLink(f.link) : null
  return '/'
}

const quando = (ts) => ts?.toDate ? new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).format(ts.toDate()) : ''

export default function Avisos() {
  const { user } = useAuth()
  const [contagem, setContagem] = useState(null)
  const [historico, setHistorico] = useState(null)
  const [f, setF] = useState(VAZIO)
  const [confirmar, setConfirmar] = useState(false)
  const [msg, setMsg] = useState({ tipo: '', texto: '' })
  const [enviando, setEnviando] = useState(false)
  const [eventos, setEventos] = useState(null)
  useEffect(() => { listarPublicados().then(setEventos).catch(() => setEventos([])) }, [])
  const locais = eventos ? [...new Map(eventos.filter((e) => e.localNome).map((e) => [slugify(e.localNome), `${e.localNome}${e.cidade ? ` · ${e.cidade}` : ''}`])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')) : []

  const carregar = async () => {
    const col = collection(db, 'inscritos')
    try {
      const total = (await getCountFromServer(col)).data().count
      const porCidade = {}
      await Promise.all(CIDADES.map(async (c) => { porCidade[c] = (await getCountFromServer(query(col, where('cidade', '==', c)))).data().count }))
      setContagem({ total, porCidade })
    } catch (e) { console.error(e); setContagem({ erro: true }) }
    try {
      const s = await getDocs(query(collection(db, 'envios'), orderBy('criadoEm', 'desc'), limit(15)))
      setHistorico(s.docs.map((d) => ({ id: d.id, ...d.data() })))
    } catch (e) { console.error(e); setHistorico([]) }
  }
  useEffect(() => { carregar() }, [])

  const alvo = contagem && !contagem.erro ? (f.cidade ? contagem.porCidade[f.cidade] || 0 : contagem.total) : null
  const link = caminho(f)
  const valido = f.titulo.trim() && f.corpo.trim() && link

  const enviar = async (teste) => {
    if (!valido) return setMsg({ tipo: 'erro', texto: link ? 'Escreva o título e o texto.' : f.destino === 'outro' ? 'O link precisa ser do oquevairolar.com.br (ou um caminho como /semana).' : 'Escolha para onde o aviso leva.' })
    if (!teste && !confirmar) return setConfirmar(true)
    setEnviando(true); setMsg({ tipo: '', texto: '' })
    try {
      await addDoc(collection(db, 'envios'), {
        titulo: f.titulo.trim().slice(0, MAX_TITULO), corpo: f.corpo.trim().slice(0, MAX_TEXTO), url: link,
        cidade: teste ? '' : f.cidade, teste, por: user.uid, status: 'pendente', criadoEm: serverTimestamp(),
      })
      setMsg({ tipo: 'ok', texto: teste ? 'Teste na fila. Chega no seu celular (o do app Admin com avisos ligados) em até uns 10 minutos.' : 'Aviso na fila. Sai em até uns 10 minutos; o resultado aparece no histórico abaixo.' })
      if (!teste) setF(VAZIO)
      setConfirmar(false); carregar()
    } catch (e) { console.error(e); setMsg({ tipo: 'erro', texto: 'Não deu para salvar o aviso. Tente de novo.' }) }
    setEnviando(false)
  }
  const mudar = (k) => (e) => { setF((x) => ({ ...x, [k]: e.target.value })); setConfirmar(false) }

  return (
    <div>
      <h1 className="font-display text-4xl uppercase">Avisos no celular</h1>
      <p className="mt-1 text-muted">Escreva uma notificação e mande para quem ligou os avisos no app. Só sai quando você mandar.</p>

      <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface p-4">
        <span className="grid size-11 place-items-center rounded-xl bg-brand/10 text-brand-ink"><Smartphone className="size-5" aria-hidden /></span>
        {!contagem ? <div className="esqueleto h-6 w-48 rounded" />
          : contagem.erro ? <p className="text-sm text-danger">Não deu para contar os aparelhos (as regras do Firestore já foram publicadas?).</p>
          : <p className="text-sm"><b className="font-display text-2xl">{contagem.total}</b> {contagem.total === 1 ? 'aparelho recebe' : 'aparelhos recebem'} os avisos
            {Object.entries(contagem.porCidade).filter(([, n]) => n).length > 0 && <span className="block text-muted">{Object.entries(contagem.porCidade).filter(([, n]) => n).sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c} ${n}`).join(' · ')}</span>}</p>}
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4 rounded-2xl border border-line bg-surface p-5">
          <label className="block"><span className="rotulo">Título <span className="font-normal text-muted">({f.titulo.length}/{MAX_TITULO})</span></span>
            <input className="campo" maxLength={MAX_TITULO} value={f.titulo} onChange={mudar('titulo')} placeholder="A agenda do fim de semana saiu!" /></label>
          <label className="block"><span className="rotulo">Texto <span className="font-normal text-muted">({f.corpo.length}/{MAX_TEXTO})</span></span>
            <textarea className="campo min-h-24" maxLength={MAX_TEXTO} value={f.corpo} onChange={mudar('corpo')} placeholder="Rock, sertanejo e pagode em Beltrão, Pato e região. Bora?" /></label>
          <label className="block"><span className="rotulo">Ao tocar, abre</span>
            <select className="campo" value={f.destino} onChange={mudar('destino')}>
              {DESTINOS.map((d) => <option key={d.v} value={d.v}>{d.nome}</option>)}
            </select></label>
          {f.destino === 'evento' && <label className="block"><span className="rotulo">Qual evento</span>
            <select className="campo" value={f.evento} onChange={mudar('evento')} disabled={!eventos}>
              <option value="">{eventos ? 'Escolha o evento' : 'Carregando eventos…'}</option>
              {eventos?.map((e) => <option key={e.id} value={e.id}>{diaSemana(e.inicio)} {diaMes(e.inicio)} {mesCurto(e.inicio)}{horaDe(e) ? ` ${horaDe(e)}` : ''} · {e.titulo}{e.cidade ? ` (${e.cidade})` : ''}</option>)}
            </select></label>}
          {f.destino === 'local' && <label className="block"><span className="rotulo">Qual local</span>
            <select className="campo" value={f.local} onChange={mudar('local')} disabled={!eventos}>
              <option value="">{eventos ? 'Escolha o local' : 'Carregando locais…'}</option>
              {locais.map(([slug, nome]) => <option key={slug} value={slug}>{nome}</option>)}
            </select>
            <span className="mt-1 block text-xs text-muted">Lista os locais que têm evento na agenda.</span></label>}
          {f.destino === 'outro' && <label className="block"><span className="rotulo">Link</span>
            <input className="campo" value={f.link} onChange={mudar('link')} placeholder="Ex.: /amigos ou https://oquevairolar.com.br/..." />
            {f.link && !link && <span className="mt-1 block text-sm text-danger">Use um link do oquevairolar.com.br.</span>}</label>}
          <label className="block"><span className="rotulo">Para quem</span>
            <select className="campo" value={f.cidade} onChange={mudar('cidade')}>
              <option value="">Todo mundo{contagem?.total != null ? ` (${contagem.total})` : ''}</option>
              {CIDADES.map((c) => <option key={c} value={c}>Só quem escolheu {c}{contagem?.porCidade ? ` (${contagem.porCidade[c] || 0})` : ''}</option>)}
            </select>
            <span className="mt-1 block text-xs text-muted">A cidade é a que a pessoa escolheu no app. Quem deixou "todas" só recebe em "Todo mundo".</span></label>

          {msg.texto && <p role="alert" className={`rounded-xl p-3 text-sm font-semibold ${msg.tipo === 'erro' ? 'bg-danger/10 text-danger' : 'bg-brand/10 text-brand-ink'}`}>{msg.texto}</p>}
          <div className="flex flex-wrap gap-2">
            <button onClick={() => enviar(true)} disabled={enviando} className="btn-ghost"><FlaskConical className="size-4" aria-hidden /> Mandar teste só pra mim</button>
            <button onClick={() => enviar(false)} disabled={enviando || alvo === 0} className={confirmar ? 'btn-accent' : 'btn-brand'}>
              <Send className="size-4" aria-hidden /> {confirmar ? `Confirmar: enviar para ${alvo ?? '?'} ${alvo === 1 ? 'aparelho' : 'aparelhos'}` : 'Enviar aviso'}</button>
            {confirmar && <button onClick={() => setConfirmar(false)} className="btn-ghost">Cancelar</button>}
          </div>
          <p className="text-xs text-muted">O teste vai para os celulares onde você ligou "Ativar avisos" no painel admin. O aviso sai em até uns 10 minutos (o robô do site roda a cada 10 min).</p>
        </div>

        <div>
          <p className="rotulo">Como aparece no celular</p>
          <div className="mt-2 rounded-2xl bg-[#1f1f24] p-3 text-white shadow-xl">
            <div className="flex items-center gap-2 text-xs text-white/60"><img src="/icons/icon-192-v2.png" alt="" className="size-4 rounded" /> O Que Vai Rolar · agora</div>
            <p className="mt-1.5 line-clamp-2 text-sm font-semibold">{f.titulo || 'Título do aviso'}</p>
            <p className="line-clamp-3 text-sm text-white/80">{f.corpo || 'Texto do aviso aparece aqui.'}</p>
          </div>
          <p className="mt-2 text-xs text-muted">Cada celular mostra de um jeito; textos longos são cortados. Tocando, abre {!link ? '…' : link === '/' ? 'o início do app' : <b>{f.destino === 'evento' ? eventos?.find((e) => e.id === f.evento)?.titulo : f.destino === 'local' ? locais.find(([sl]) => sl === f.local)?.[1] : link}</b>}.</p>
          <p className="mt-3 rounded-xl bg-surface-2 p-3 text-xs text-muted">iPhone só recebe se a pessoa instalou o app na tela de início (iOS 16.4 ou mais novo) e ligou os avisos.</p>
        </div>
      </div>

      <h2 className="mt-10 flex items-center gap-2 font-display text-2xl uppercase"><BellRing className="size-5 text-brand-ink" aria-hidden /> Enviados</h2>
      {!historico ? <div className="esqueleto mt-3 h-20 rounded-2xl" />
        : !historico.length ? <p className="mt-2 text-muted">Nenhum aviso enviado ainda.</p>
        : <ul className="mt-3 grid gap-2">{historico.map((h) => (
          <li key={h.id} className="rounded-2xl border border-line bg-surface p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <b className="min-w-0 flex-1 truncate">{h.titulo}</b>
              {h.teste && <span className="rounded-md bg-surface-2 px-1.5 py-0.5 text-xs font-bold uppercase text-muted">teste</span>}
              <span className={`rounded-md px-1.5 py-0.5 text-xs font-bold ${h.status === 'enviado' ? 'bg-brand/10 text-brand-ink' : h.status === 'expirado' ? 'bg-danger/10 text-danger' : 'bg-accent text-on-accent'}`}>
                {h.status === 'enviado' ? `${h.enviados || 0} entregues${h.falhas ? ` · ${h.falhas} falharam` : ''}` : h.status === 'expirado' ? 'não saiu' : 'na fila'}</span>
            </div>
            <p className="text-muted">{h.corpo}</p>
            <p className="text-xs text-muted">{quando(h.criadoEm)}{h.cidade ? ` · ${h.cidade}` : h.teste ? '' : ' · todo mundo'}{h.url && h.url !== '/' ? ` · ${h.url}` : ''}</p>
          </li>))}</ul>}
    </div>
  )
}
