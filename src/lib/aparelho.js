// Identidade do aparelho para avisos e lembretes (sem conta Google).
// vid: código do aparelho (também usado nas estatísticas). chave: segredo que só este aparelho conhece;
// as regras do Firestore exigem a mesma chave para mudar ou desligar o registro dele.
const aleatorio = (n) => {
  const b = new Uint8Array(n); crypto.getRandomValues(b)
  return Array.from(b, (x) => 'abcdefghijklmnopqrstuvwxyz0123456789'[x % 36]).join('')
}
export function visitante() {
  try { let v = localStorage.getItem('vid'); if (!v) { v = Math.random().toString(36).slice(2, 12); localStorage.setItem('vid', v) } return v } catch { return null }
}
export function chaveAparelho() {
  try { let c = localStorage.getItem('chaveAparelho'); if (!c) { c = aleatorio(32); localStorage.setItem('chaveAparelho', c) } return c } catch { return null }
}
