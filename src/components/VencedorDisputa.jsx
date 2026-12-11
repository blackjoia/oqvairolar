import { Link } from 'react-router-dom'
import { Trophy, ChevronRight } from 'lucide-react'
import { DISPUTA, disputaAtiva, doVencedor } from '../lib/disputa'
import { slugify } from '../lib/eventos'

const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const hora = (d) => `${d.getHours()}h${d.getMinutes() ? String(d.getMinutes()).padStart(2, '0') : ''}`

// Faixa do bar vencedor da disputa dos bares, no topo da agenda de sexta à noite até domingo.
export default function VencedorDisputa({ eventos, cidade }) {
  if (!disputaAtiva() || (cidade && cidade !== DISPUTA.cidade)) return null
  const lista = (eventos || []).filter(doVencedor).sort((a, b) => a.inicio - b.inicio)
  return (
    <section aria-label="Vencedor da disputa dos bares" className="relative mt-5 max-w-xl overflow-hidden rounded-3xl bg-[#1a1630] p-5 text-white ring-2 ring-inset ring-accent">
      <Trophy className="absolute -right-5 -top-5 size-36 rotate-12 text-accent opacity-15" aria-hidden />
      <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-accent"><Trophy className="size-4" aria-hidden /> Vencedor da disputa dos bares</p>
      <h2 className="mt-2 font-display text-4xl uppercase leading-none">{DISPUTA.local}</h2>
      <p className="mt-1 text-sm opacity-80">O bar mais comentado no nosso Instagram. Os rolês dele estão no topo da agenda até domingo.</p>
      {lista.length > 0 && (
        <ul className="mt-4 space-y-2">
          {lista.map((e) => (
            <li key={e.id}>
              <Link to={`/evento/${e.id}`} className="flex items-center gap-3 rounded-2xl bg-white/10 p-2.5 pr-3 hover:bg-white/15">
                <span className="grid w-14 shrink-0 place-items-center rounded-xl bg-accent py-1.5 leading-none text-on-accent">
                  <span className="text-xs font-extrabold uppercase">{DIAS[e.inicio.getDay()]}</span>
                  {!e.semHora && <span className="font-display text-lg">{hora(e.inicio)}</span>}
                </span>
                <span className="min-w-0 flex-1 text-sm font-bold leading-snug">{e.titulo}</span>
                <ChevronRight className="size-5 shrink-0 text-accent" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link to={`/local/${slugify(DISPUTA.local)}`} className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-accent underline-offset-4 hover:underline">Ver o {DISPUTA.local} <ChevronRight className="size-4" aria-hidden /></Link>
    </section>
  )
}
