import { Link } from 'react-router-dom'

export function Foto({ p, className = 'size-12' }) {
  return p.foto
    ? <img src={p.foto} alt="" referrerPolicy="no-referrer" className={`${className} shrink-0 rounded-full object-cover`} />
    : <span className={`${className} grid shrink-0 place-items-center rounded-full bg-surface-2 font-display text-xl`}>{p.nome?.[0]}</span>
}

export function Linha({ p, children, sub }) {
  return (
    <li className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
      <Link to={`/u/${p.uid}`} className="flex min-w-0 flex-1 items-center gap-3">
        <Foto p={p} />
        <span className="min-w-0"><b className="block truncate">{p.nome}</b>{sub && <span className="block truncate text-sm text-muted">{sub}</span>}</span>
      </Link>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </li>
  )
}

// Por que a pessoa foi sugerida (o robô manda "motivo"; contas antigas só têm emComum).
export function motivoSugestao(p) {
  if (p.motivo) return p.motivo
  return p.emComum === 1 ? '1 rolê em comum' : `${p.emComum} rolês em comum`
}
