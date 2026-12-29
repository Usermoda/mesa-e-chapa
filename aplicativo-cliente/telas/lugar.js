// =====================================================================
// QUAL RESTAURANTE ESTÁ ABERTO NO APLICATIVO
// Fica no lugar de telas/publico/lugar.js, da página da internet. O que muda aqui:
//   - as perguntas vão para o endereço do restaurante escolhido
//   - sacola, endereços e pedidos ficam separados por restaurante
//   - o restaurante reconhece o celular por um código guardado, e não por cookie
// =====================================================================
const ler = (chave, padrao) => { try { return JSON.parse(localStorage.getItem(chave)) ?? padrao; } catch { return padrao; } };
const por = (chave, valor) => { try { localStorage.setItem(chave, JSON.stringify(valor)); } catch { /* celular sem espaço: funciona, mas não lembra */ } };

// ---------- A lista do cliente ----------
export const restaurantes = () => ler('restaurantes', []);
export const aberto = () => ler('aberto', '');
const casasDe = (r) => [...new Set([r.casa, ...(r.rede?.lojas || []).map((l) => l.casa)])];
export const andando = (r) => casasDe(r).some((casa) => ler(`${casa}|pedidos`, [])[0]?.andando);
export function abrir(casa) { por('aberto', casa); location.hash = ''; location.reload(); }
// Lojas do mesmo dono são um item só na lista. "casa" é a última que a pessoa abriu
const mesmo = (a, b) => a.casa === b.casa || (!!a.rede && a.rede.id === b.rede?.id);
export function lembrar(novo) { por('restaurantes', [novo, ...restaurantes().filter((r) => !mesmo(r, novo))].slice(0, 30)); }
const apagarDe = (casa) => { for (const g of [localStorage, sessionStorage]) for (const k of Object.keys(g)) if (k.startsWith(casa + '|')) g.removeItem(k); };
export function tirar(r) { [...casasDe(r), r.rede?.id].filter(Boolean).forEach(apagarDe); por('restaurantes', restaurantes().filter((x) => !mesmo(x, r))); }

// ---------- Várias lojas do mesmo dono: qual é a melhor para esta pessoa? ----------
export const ondeEstou = (rede) => ler(`${rede.id}|onde`, null); // o último endereço que ela procurou nesta marca
export const guardarOnde = (rede, onde) => por(`${rede.id}|onde`, onde);
export const escolhendo = () => { const id = ler('escolher', ''); return id && restaurantes().find((r) => r.rede?.id === id); };
export const escolher = (rede) => por('escolher', rede ? rede.id : '');

// Pergunta a todas as lojas ao mesmo tempo. onde = { rua, numero, cidade }, { lat, lng } ou null (só saber se está aberta)
export async function procurarLojas(rede, onde) {
  const respostas = await Promise.all(rede.lojas.map(async (l) => {
    const perto = typeof onde?.lat === 'number' && l.lat !== null ? distancia(onde, l) : null;
    try {
      const r = await fetch(l.casa + '/api/atende', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(onde?.rua ? onde : {}), signal: AbortSignal.timeout(12_000) });
      if (!r.ok) throw new Error(); const j = await r.json(); return { ...l, km: perto, entrega: null, ...j, ...(perto !== null ? { km: perto } : {}) };
    } catch { return { ...l, km: perto, entrega: null, aberto: false, fora: true }; } // computador da loja desligado
  }));
  // Primeiro as abertas que entregam ali, depois as que podem entregar, as fechadas e as que não entregam. Entre iguais, a mais perto
  const vez = (l) => (l.fora ? 4 : l.entrega === false ? 3 : !l.aberto ? 2 : l.entrega ? 0 : 1);
  return respostas.sort((a, b) => vez(a) - vez(b) || (a.km ?? 1e9) - (b.km ?? 1e9) || a.nome.localeCompare(b.nome, 'pt-BR'));
}
const distancia = (a, b) => { // em linha reta, igual a servidor/mapa.js
  const rad = (g) => g * Math.PI / 180, x = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return Math.round(127420 * Math.asin(Math.min(1, Math.sqrt(x)))) / 10;
};
// Abre a loja escolhida já com o nome e o celular usados nas outras, e com o endereço que acabou de procurar
export function abrirLoja(r, loja, onde) {
  const de = casasDe(r).map((c) => ler(`${c}|dados`, null)).find((d) => d?.telefone), aqui = ler(`${loja.casa}|dados`, {}), dados = { ...(de && { nome: de.nome, telefone: de.telefone }), ...aqui };
  if (onde?.rua && onde.numero && loja.bairro_id) {
    const lista = dados.enderecos || [], igual = (e) => e.rua === loja.rua && e.numero === onde.numero && e.bairro_id === loja.bairro_id, i = lista.findIndex(igual);
    dados.enderecos = i >= 0 ? lista : [...lista, { rua: loja.rua, numero: onde.numero, bairro_id: loja.bairro_id, complemento: '', referencia: '' }].slice(-5);
    dados.atual = i >= 0 ? i : dados.enderecos.length - 1; dados.tipo = 'entrega';
  }
  por(`${loja.casa}|dados`, dados); escolher(null); abrir(loja.casa);
}

// O que a pessoa digitou ou a câmera leu vira o endereço do restaurante: https://cardapio.exemplo.com.br
export function arrumar(texto) {
  const t = String(texto || '').trim(); let u = null;
  try { if (!/\s/.test(t)) u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : 'https://' + t); } catch { /* não é um endereço */ }
  if (!t) throw new Error('Escreva o endereço do cardápio.');
  if (u?.protocol === 'http:') throw new Error('Este código é do Wi-Fi do restaurante. Use o endereço da internet, que começa com https.');
  if (u?.protocol !== 'https:' || !u.hostname.includes('.') || u.username || u.password) throw new Error('Isto não é o endereço de um cardápio. Confira e tente de novo.');
  return u.origin;
}

// Confere se naquele endereço existe mesmo um cardápio, e devolve o nome, a cor e o logo
export async function conferir(casa) {
  let l;
  try { const r = await fetch(casa + '/api/loja', { signal: AbortSignal.timeout(20_000) }); if (r.ok) l = await r.json(); } catch { /* sem resposta, ou não é um cardápio */ }
  if (typeof l?.nome !== 'string' || !Array.isArray(l.produtos)) throw new Error('Não achei o cardápio neste endereço. Confira se está certo. Se estiver, o restaurante pode estar com o computador desligado.');
  return marca(casa, l);
}
const marca = (casa, l) => ({ casa, nome: l.rede?.marca || l.nome, rede: redeCerta(l.rede), cor: /^#[0-9a-f]{6}$/i.test(l.cor) ? l.cor : '#0B6B45', logo: l.logo ? casa + l.logo : '' });

// Só entram na lista lojas com endereço https
const redeCerta = (r) => { const lojas = (Array.isArray(r?.lojas) ? r.lojas : []).filter((l) => /^https:\/\/[a-z0-9.-]+$/.test(l?.casa)); return typeof r?.id === 'string' && lojas.length > 1 ? { id: r.id, marca: r.marca, lojas } : null; };

// ---------- O que as telas do cardápio usam (igual ao da página) ----------
const casa = aberto();
export const noApp = true;
export const endereco = (caminho) => casa + caminho;
export const chaveDe = (chave) => `${casa}|${chave}`;
export const cabecalhos = () => { const codigo = ler(chaveDe('aparelho'), ''); return codigo ? { 'X-Aparelho': codigo } : {}; };
export function receber(r) {
  if (r?.aparelho) { const { aparelho, ...resto } = r; por(chaveDe('aparelho'), aparelho); return resto; }
  if (Array.isArray(r?.produtos)) { // chegou o cardápio: fotos e logo vêm do restaurante, e a lista fica com o nome e a cor de agora
    const m = marca(casa, r); lembrar(m);
    return { ...r, logo: m.logo, produtos: r.produtos.map((p) => ({ ...p, casa })) };
  }
  return r;
}
export const limpar = () => apagarDe(casa);
export const nomeDaLoja = (loja) => loja.rede?.lojas.find((l) => l.casa === casa)?.nome || '';
export const trocar = () => { escolher(restaurantes().find((r) => casasDe(r).includes(casa))?.rede); por('aberto', ''); location.hash = ''; location.reload(); };
