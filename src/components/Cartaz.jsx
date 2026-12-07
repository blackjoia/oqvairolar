import { useLayoutEffect, useRef } from 'react'
import { categoria } from '../lib/constantes'
import { diaMes, mesCurto, diaSemana, hora } from '../lib/datas'
import { tamanho, srcSet, TAM_CARD, TAM_LARGO } from '../lib/imagem'

// Encolhe o nome até caber inteiro no espaço entre a etiqueta da categoria e a da data.
// O tamanho do CSS é o máximo; aqui só diminui quando o nome não cabe (nome longo, card baixo,
// fonte Anton ainda carregando). Assim nenhum nome fica cortado ou embaixo da data.
function useNomeCabe(ref, maximo, texto) {
  useLayoutEffect(() => {
    const p = ref.current
    const caixa = p?.parentElement
    if (!p || !caixa) return
    const ajustar = () => {
      const H = caixa.clientHeight, W = caixa.clientWidth
      if (!H || !W) return
      p.style.fontSize = maximo
      const cabe = () => p.scrollHeight <= H + 1 && p.scrollWidth <= W + 1
      if (cabe()) return
      let lo = 6, hi = parseFloat(getComputedStyle(p).fontSize) || 40
      for (let i = 0; i < 10; i++) {
        const m = (lo + hi) / 2
        p.style.fontSize = `${m}px`
        if (cabe()) lo = m; else hi = m
      }
      p.style.fontSize = `${Math.floor(lo * 10) / 10}px`
    }
    ajustar()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(ajustar) : null
    ro?.observe(caixa)
    let vivo = true
    document.fonts?.ready?.then(() => { if (vivo) ajustar() })
    return () => { vivo = false; ro?.disconnect() }
  }, [ref, maximo, texto])
}

// Cartaz do evento. Sem imagem, monta um cartaz automático com o nome,
// a data e a cor do tipo de evento.
// sizes: quanto o cartaz ocupa na tela (escolhe o arquivo certo). prioridade: está no topo da tela, baixa primeiro.
export default function Cartaz({ evento: e, sizes, prioridade = false, ...props }) {
  if (e.cartazUrl) {
    const { className = '', largo = false } = props
    return <img src={tamanho(e.cartazUrl, 720)} srcSet={srcSet(e.cartazUrl)} sizes={sizes || (largo ? TAM_LARGO : TAM_CARD)}
      alt={`Cartaz: ${e.titulo}`} loading={prioridade ? 'eager' : 'lazy'} fetchPriority={prioridade ? 'high' : undefined} decoding="async"
      className={`object-cover ${className}`} />
  }
  return <CartazAuto evento={e} {...props} />
}

function CartazAuto({ evento: e, className = '', comData = true, marca = true, largo = false }) {
  const nome = useRef(null)
  const cat = categoria(e.categoria)
  const { Icone } = cat
  const titulo = (e.titulo || 'Novo evento').toUpperCase()
  const tam = titulo.length > 40 ? 10.5 : titulo.length > 24 ? 13.5 : titulo.length > 14 ? 16.5 : 21
  // Largo (paisagem, card grande): as etiquetas seguem a largura, mas com teto pela altura (cqh) para o card baixo.
  // Esse é o tamanho máximo; useNomeCabe encolhe quando precisa.
  const fonte = largo ? `${tam * 0.62}cqw` : `${tam}cqw`
  useNomeCabe(nome, fonte, titulo)
  return (
    <div className={`relative overflow-hidden ${className}`}
      style={{ background: cat.cor, color: cat.tinta, containerType: 'size' }}
      role="img" aria-label={`Cartaz: ${e.titulo}`}>
      <Icone aria-hidden strokeWidth={1.25}
        className="absolute -bottom-[10%] -right-[14%] size-[78%] rotate-[-14deg] opacity-[.16]" />
      <div className={`absolute inset-0 flex flex-col justify-between ${largo ? 'gap-[min(1.5cqw,3cqh)] p-[min(4.5cqw,9cqh)]' : 'gap-[2cqw] p-[7cqw]'}`}>
        <span className={`inline-flex w-fit max-w-[74%] shrink-0 items-center rounded-[1.5cqw] bg-black/25 font-bold uppercase tracking-[.04em] ${largo ? 'gap-[2cqw] px-[3cqw] py-[1.2cqw] text-[max(11px,min(3.2cqw,8cqh))]' : 'gap-[2cqw] px-[3cqw] py-[1.2cqw] text-[max(11px,4.6cqw)]'}`}>
          <Icone aria-hidden className={`${largo ? 'size-[max(12px,min(3.6cqw,9cqh))]' : 'size-[max(12px,5.5cqw)]'} shrink-0`} strokeWidth={2.4} /><span className="truncate">{cat.curto || cat.nome}</span>
        </span>
        <div className="relative flex min-h-0 flex-1 items-center overflow-hidden">
          <p ref={nome} className="w-full font-display leading-[.92] tracking-[-.01em]" style={{ fontSize: fonte }}>{titulo}</p>
        </div>
        <div className="flex shrink-0 items-end justify-between gap-[3cqw]">
          {comData && e.inicio ? (
            <span className={`rounded-[2.5cqw] bg-accent font-display leading-none text-on-accent ${largo ? 'px-[min(3cqw,7cqh)] py-[min(1.5cqw,3.5cqh)]' : 'px-[3cqw] py-[1.5cqw]'}`}>
              <span className={largo ? 'text-[min(6cqw,16cqh)]' : 'text-[9cqw]'}>{diaMes(e.inicio)}</span>{' '}
              <span className={`${largo ? 'text-[min(3.6cqw,9.5cqh)]' : 'text-[5.5cqw]'} uppercase`}>{mesCurto(e.inicio)} · {diaSemana(e.inicio)}{e.semHora ? '' : ` ${hora(e.inicio)}`}</span>
            </span>
          ) : <span />}
          {marca ? <span className={`font-display ${largo ? 'text-[min(3.4cqw,9cqh)]' : 'text-[5cqw]'} uppercase opacity-80`}>oquevairolar</span> : <span />}
        </div>
      </div>
    </div>
  )
}
