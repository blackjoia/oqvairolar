import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { UserPlus, LoaderCircle, Clock, ChevronRight } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { useAmigos } from '../lib/amigos-ctx'
import { sugestoes, pedirAmizade } from '../lib/amigos'
import { Linha, motivoSugestao } from './Pessoa'

// "Talvez você conheça": pessoas de perfil aberto com rolês ou gostos parecidos (montado pelo robô).
// Usado em Amigos (lista toda) e em Meus rolês (as primeiras, com link para ver mais).
export default function SugestoesAmigos({ max = 12, verMais = false, titulo = 'Talvez você conheça', className = 'mt-8' }) {
  const { usuario } = useAuth()
  const { amigos, recebidos, enviados, pronto, recarregar } = useAmigos()
  const [lista, setLista] = useState([])
  const [ocupado, setOcupado] = useState('')
  const [pedidos, setPedidos] = useState([])
  useEffect(() => {
    if (!usuario || !pronto) return
    sugestoes(usuario.uid, [...amigos, ...recebidos, ...enviados]).then(setLista).catch(() => {})
  }, [usuario?.uid, pronto]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!usuario || !lista.length) return null
  const pedir = async (uid) => {
    setOcupado(uid)
    try { await pedirAmizade(usuario.uid, uid); setPedidos((p) => [...p, uid]); recarregar() } catch (e) { console.warn(e) }
    setOcupado('')
  }
  const mostrar = lista.filter((p) => !amigos.includes(p.uid)).slice(0, max)
  if (!mostrar.length) return null
  return (
    <section className={className}>
      <div className="flex items-end justify-between gap-3">
        <h2 className="font-display text-2xl uppercase">{titulo}</h2>
        {verMais && lista.length > max && <Link to="/amigos" className="link-toque -my-2 gap-0.5 text-sm font-semibold text-brand-ink">Ver mais <ChevronRight className="size-4" aria-hidden /></Link>}
      </div>
      <p className="text-sm text-muted">Gente que curte os mesmos rolês que você.</p>
      <ul className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
        {mostrar.map((p) => (
          <Linha key={p.uid} p={p} sub={motivoSugestao(p)}>
            {pedidos.includes(p.uid) || enviados.includes(p.uid)
              ? <span className="inline-flex items-center gap-1 text-sm font-semibold text-muted"><Clock className="size-4" aria-hidden /> Enviado</span>
              : <button onClick={() => pedir(p.uid)} disabled={!!ocupado} className="btn-brand px-3 py-2 text-sm">{ocupado === p.uid ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <UserPlus className="size-4" aria-hidden />} Adicionar</button>}
          </Linha>
        ))}
      </ul>
    </section>
  )
}
