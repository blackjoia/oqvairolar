import { agoraMs } from './relogio'

// Disputa dos bares (Instagram): o bar mais comentado fica no topo da agenda de sexta à noite até domingo.
// Para a próxima rodada, troque os dados abaixo. Fora da janela, nada aparece.
export const DISPUTA = {
  local: 'Bar do Plets',
  instagram: 'bardoplets',
  cidade: 'Francisco Beltrão',
  de: Date.parse('2026-12-11T18:00:00-03:00'),
  ate: Date.parse('2026-12-14T04:00:00-03:00'),
}

// Só no modo de desenvolvimento: ?previa-disputa mostra como fica antes da hora
const previa = () => import.meta.env.DEV && typeof location !== 'undefined' && location.search.includes('previa-disputa')
export const disputaAtiva = (t = agoraMs()) => !!DISPUTA.local && (previa() || (t >= DISPUTA.de && t < DISPUTA.ate))
// Evento do bar vencedor dentro do fim de semana da disputa
export const doVencedor = (e) => e.localNome === DISPUTA.local && e.inicio.getTime() < DISPUTA.ate && (e.fim || e.inicio).getTime() >= DISPUTA.de - 6 * 3600000
// Marca os eventos do vencedor como destaque enquanto a disputa vale (sem mexer no banco)
export const comDisputa = (lista) => (disputaAtiva() ? lista.map((e) => (doVencedor(e) ? { ...e, destaque: true, vencedor: true } : e)) : lista)
