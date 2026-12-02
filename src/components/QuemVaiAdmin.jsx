// Painel admin: quem marcou "Eu vou" / "Tenho interesse" num evento.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Users } from 'lucide-react'
import { presencasDoEvento } from '../lib/social'

const quando = (d) => d ? d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''

export default function QuemVaiAdmin({ evento }) {
  const [lista, setLista] = useState(null)
  const [erro, setErro] = useState('')
  const abrir = (ev) => {
    if (!ev.currentTarget.open || lista) return
    presencasDoEvento(evento.id).then(setLista).catch((e) => { console.error(e); setErro('Não deu para carregar: ' + e.message) })
  }
  return (
    <details className="mt-1" onToggle={abrir}>
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-full border border-line px-2 py-0.5 text-xs font-bold text-muted hover:border-brand hover:text-brand-ink">
        <Users className="size-3.5" aria-hidden /> {evento.vao ? `${evento.vao} ${evento.vao === 1 ? 'vai' : 'vão'}` : 'Quem vai'}
      </summary>
      <div className="mt-2 rounded-xl bg-surface-2 p-2 text-sm">
        {erro && <p className="text-danger">{erro}</p>}
        {!lista && !erro && <p className="text-muted">Carregando…</p>}
        {lista && lista.length === 0 && <p className="text-muted">Ninguém marcou ainda.</p>}
        {lista && lista.length > 0 && (
          <ul className="space-y-1.5">
            {lista.map((p, i) => (
              <li key={i} className="flex items-center gap-2">
                {p.usuario?.foto
                  ? <img src={p.usuario.foto} alt="" referrerPolicy="no-referrer" className="size-7 rounded-full object-cover" />
                  : <span className="grid size-7 place-items-center rounded-full bg-surface text-xs font-bold">{(p.usuario?.nome || '?')[0]}</span>}
                <span className="min-w-0 flex-1 truncate">
                  {p.uid
                    ? <Link to={`/u/${p.uid}`} className="font-bold hover:text-brand-ink">{p.usuario?.nome || 'Conta sem nome'}</Link>
                    : <span className="text-muted">Sem conta (marcou antes do login ser obrigatório)</span>}
                  {p.uid && !p.perfil && <span className="ml-1 text-xs text-muted">· perfil fechado</span>}
                </span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${p.tipo === 'vou' ? 'bg-accent text-on-accent' : 'border border-line text-muted'}`}>{p.tipo === 'vou' ? 'Eu vou' : 'Interesse'}</span>
                <span className="hidden shrink-0 text-xs text-muted sm:inline">{quando(p.em)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  )
}
