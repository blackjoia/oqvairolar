import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { X, Share2 } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { useAmigos } from '../lib/amigos-ctx'
import { compartilharConvite } from '../lib/amigos'

// Balão que apresenta o botão Amigos para quem tem conta e ainda não tem amigos.
// Aparece uma vez por aparelho (mesmo estilo do balão da conta); some ao fechar ou ao tocar numa opção.
const CHAVE = 'oqv-balao-amigos-visto'
const jaViu = () => { try { return localStorage.getItem(CHAVE) === '1' } catch { return true } }
const marcarVisto = () => { try { localStorage.setItem(CHAVE, '1') } catch { /* navegação privada */ } }

export default function BalaoAmigos({ onMostrar }) {
  const { usuario } = useAuth()
  const { amigos, recebidos, enviados, pronto } = useAmigos()
  const [fase, setFase] = useState('fora') // fora | dentro | saindo | fim
  const semNinguem = pronto && !amigos.length && !recebidos.length && !enviados.length

  useEffect(() => {
    if (!usuario || !semNinguem || fase !== 'fora' || jaViu() || location.pathname.startsWith('/amigos')) return
    const t = setTimeout(() => { marcarVisto(); setFase('dentro') }, 1200)
    return () => clearTimeout(t)
  }, [usuario, semNinguem, fase])
  useEffect(() => { onMostrar?.(fase === 'dentro') }, [fase, onMostrar])
  useEffect(() => {
    if (fase !== 'saindo') return
    const t = setTimeout(() => setFase('fim'), 220)
    return () => clearTimeout(t)
  }, [fase])

  if (fase === 'fora' || fase === 'fim') return null
  const fechar = () => setFase('saindo')
  return (
    <div role="dialog" aria-label="Chame seus amigos" className={`balao-conta balao-amigos ${fase === 'saindo' ? 'saindo' : ''}`}>
      <p className="balao-conta-titulo">Chame seus <span>amigos</span></p>
      <p className="balao-conta-texto">Veja em quais rolês eles vão. Quem entrar pelo seu convite já vira seu amigo.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => { compartilharConvite(usuario, 'balao'); fechar() }} className="balao-amigos-btn"><Share2 className="size-4" aria-hidden /> Convidar</button>
        <Link to="/amigos" onClick={fechar} className="balao-amigos-link">Procurar</Link>
      </div>
      <button type="button" onClick={fechar} aria-label="Fechar aviso" className="balao-conta-x"><X className="size-4" aria-hidden /></button>
    </div>
  )
}
