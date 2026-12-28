// =====================================================================
// O QUE FICA GUARDADO NO CELULAR DO MOTOBOY
// Na rua não há Wi-Fi do restaurante. Por isso a rota e o que ele já marcou
// ficam no celular até tudo ser entregue ao caixa.
// Os dados do cliente saem do celular quando a entrega termina, ou em 24 horas.
// =====================================================================
const CHAVE = 'motoboy-rota-', ATUAL = 'motoboy-atual', DIA = 864e5;
const VAZIO = { minhas: [], fila: [], feitas: [], formas: [], acertar: [] };

export function lerGuardado(id) {
  let g; try { g = JSON.parse(localStorage.getItem(CHAVE + id)); } catch { /* estragado: começa de novo */ }
  if (!g) return VAZIO;
  return Date.now() - g.em > DIA ? { ...VAZIO, ...g, minhas: [] } : { ...VAZIO, ...g };
}
export function guardar(id, g) {
  if (!g.minhas.length && !g.fila.length) localStorage.removeItem(CHAVE + id);
  else localStorage.setItem(CHAVE + id, JSON.stringify({ ...g, em: Date.now() }));
}
// Quem está usando e as cores, para a tela abrir sem falar com o caixa
export const guardarQuem = (eu, config) => localStorage.setItem(ATUAL, JSON.stringify({ eu, config: { ...config, logo: '' } }));
export function esquecer(id) { localStorage.removeItem(CHAVE + id); localStorage.removeItem(ATUAL); }
// Há uma rota para abrir sem conexão? Devolve { eu, config } ou null
export function rotaGuardada() {
  let a; try { a = JSON.parse(localStorage.getItem(ATUAL)); } catch { /* nada guardado */ }
  if (!a?.eu) return null;
  const g = lerGuardado(a.eu.id);
  return g.minhas.length || g.fila.length ? a : null;
}

// No aplicativo Android, guarda também os arquivos da tela, para abrir na rua mesmo se o celular fechar o app.
// Devolve true (guardou), false (não deu) ou null (é navegador: não dá para guardar com http)
export function guardarTela() {
  if (!window.TelasAndroid) return null;
  const daqui = performance.getEntriesByType('resource').map((r) => new URL(r.name)).filter((u) => u.origin === location.origin && !u.pathname.startsWith('/api/')).map((u) => u.pathname);
  try { return !!window.TelasAndroid.guardar(JSON.stringify([...new Set(['/', ...daqui])])); } catch { return false; }
}
// Terminou a rota: da próxima vez o aplicativo abre direto do caixa, sempre atualizado
export function soltarTela() { try { window.TelasAndroid?.soltar(); } catch { /* aplicativo antigo */ } }
