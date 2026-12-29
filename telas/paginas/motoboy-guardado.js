// =====================================================================
// O QUE FICA GUARDADO NO CELULAR DO MOTOBOY
// Na rua não há conexão com o restaurante. Por isso ficam no celular:
//   esperando  os pedidos para entregar, do jeito que estavam na última conexão. Nome, telefone,
//              recado e itens só dos que ele escolheu levar; dos outros, o endereço e quanto cobrar;
//   minhas     a rota dele;
//   fila       o que ele marcou e falta mandar (saída, chegada, entrega), na ordem em que aconteceu;
//   avisos     o que o caixa recusou e ele ainda não leu.
// Os dados do cliente saem do celular quando a entrega termina. O pedido que não foi marcado sai na
// primeira vez que o aplicativo abrir depois de 24 horas (da saída, ou do pedido se ele não saiu).
// A fila e os avisos não têm nome, telefone nem endereço.
// =====================================================================
const CHAVE = 'motoboy-rota-', ATUAL = 'motoboy-atual', DIA = 864e5;
const VAZIO = { minhas: [], esperando: [], fila: [], avisos: [], feitas: [], formas: [], acertar: [], inicio: null, lista_em: '' };
export const temAlgo = (g) => !!(g.minhas.length || g.esperando.length || g.fila.length || g.avisos.length);

export function lerGuardado(id) {
  let g; try { g = JSON.parse(localStorage.getItem(CHAVE + id)); } catch { /* estragado: começa de novo */ }
  return g ? { ...VAZIO, ...g } : VAZIO;
}
// Pedido que ele não escolheu: fica só o endereço e quanto cobrar, sem nome, telefone, recado nem itens
const resumir = (p) => ({ ...p, cliente: '', telefone: '', recado: '', itens: [], destaque: null, resumido: true });
export function guardar(id, g) {
  if (!temAlgo(g)) localStorage.removeItem(CHAVE + id);
  else localStorage.setItem(CHAVE + id, JSON.stringify({ ...g, esperando: g.esperando.map((p) => (p.marcado ? p : resumir(p))), em: Date.now() }));
}
// Roda sempre que o aplicativo abre, com ou sem conexão e seja quem for o usuário: apaga de verdade os pedidos vencidos.
// O que falta mandar ao caixa (fila) continua, porque não tem dados do cliente.
for (const k of Object.keys(localStorage).filter((x) => x.startsWith(CHAVE))) {
  const id = k.slice(CHAVE.length), g = lerGuardado(id);
  const novo = (data) => Date.now() - new Date(String(data).replace(' ', 'T')) < DIA;
  const minhas = g.minhas.filter((p) => novo(p.saiu_em)), esperando = g.esperando.filter((p) => novo(p.aberta_em));
  if (minhas.length !== g.minhas.length || esperando.length !== g.esperando.length) guardar(id, { ...g, minhas, esperando });
}
// Quem está usando e as cores, para a tela abrir sem falar com o caixa
export const guardarQuem = (eu, config) => localStorage.setItem(ATUAL, JSON.stringify({ eu, config: { ...config, logo: '' } }));
export function esquecer(id) { localStorage.removeItem(CHAVE + id); localStorage.removeItem(ATUAL); }
// Há algo guardado para abrir sem conexão? Devolve { eu, config } ou null
export function rotaGuardada() {
  let a; try { a = JSON.parse(localStorage.getItem(ATUAL)); } catch { /* nada guardado */ }
  if (!a?.eu) return null;
  return temAlgo(lerGuardado(a.eu.id)) ? a : null;
}

// No aplicativo Android, guarda também os arquivos da tela, para abrir na rua mesmo se o celular fechar o app.
// Devolve true (guardou), false (não deu) ou null (é navegador: não dá para guardar com http)
export function guardarTela() {
  if (!window.TelasAndroid) return null;
  const daqui = performance.getEntriesByType('resource').map((r) => new URL(r.name)).filter((u) => u.origin === location.origin && !u.pathname.startsWith('/api/')).map((u) => u.pathname);
  try { return !!window.TelasAndroid.guardar(JSON.stringify([...new Set(['/', ...daqui])])); } catch { return false; }
}
// Não há mais nada guardado: da próxima vez o aplicativo abre direto do caixa, sempre atualizado
export function soltarTela() { try { window.TelasAndroid?.soltar(); } catch { /* aplicativo antigo */ } }
