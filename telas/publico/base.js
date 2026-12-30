// =====================================================================
// PEÇAS DAS PÁGINAS DO CLIENTE: conversa com o servidor, o que fica guardado
// no celular dele e as partes que se repetem em todas as telas.
// =====================================================================
import { html, useState, useEffect, createContext, useContext, reais } from '/base.js';
import { Icone } from '/icones.js';
import { endereco, chaveDe, cabecalhos, receber, limpar } from '/publico/lugar.js';

// ---------- Conversar com o servidor ----------
// O erro traz "fora: true" quando o computador do restaurante não respondeu (desligado ou sem internet)
export async function pedir(rota, corpo) {
  let r, j;
  try {
    r = await fetch(endereco('/api' + rota), { method: corpo ? 'POST' : 'GET', headers: { ...cabecalhos(), ...(corpo ? { 'Content-Type': 'application/json' } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined, signal: AbortSignal.timeout(20_000) });
    j = await r.json(); // o aviso de "desligado" do Cloudflare não é JSON e cai no erro abaixo
  } catch { throw Object.assign(new Error('Sem resposta do restaurante. Confira a sua internet e tente de novo.'), { fora: true }); }
  if (!r.ok) throw Object.assign(new Error(j.erro || 'Algo deu errado. Tente de novo.'), { status: r.status });
  return receber(j);
}

// ---------- Guardado no celular ----------
// "sempre" fica até a pessoa apagar. Sem "sempre", some ao fechar a página.
// O navegador pode proibir guardar (aba anônima). Nesse caso tudo funciona, mas não fica para a próxima vez.
const tentar = (fn, senao) => { try { return fn(); } catch { return senao; } };
export const lerGuardado = (nome, padrao) => { const chave = chaveDe(nome); return tentar(() => JSON.parse(localStorage.getItem(chave) ?? sessionStorage.getItem(chave)), null) ?? padrao; };
export function guardar(nome, valor, sempre = true) {
  const chave = chaveDe(nome);
  tentar(() => { (sempre ? sessionStorage : localStorage).removeItem(chave); (sempre ? localStorage : sessionStorage).setItem(chave, JSON.stringify(valor)); });
}
export const apagarTudo = () => tentar(limpar);

// ---------- O que todas as telas usam ----------
// const { loja, sacola, dados, ir } = usePagina();
export const Pagina = createContext(null);
export const usePagina = () => useContext(Pagina);

// As opções que aparecem para um produto: as dele e as da categoria inteira
export const opcoesDe = (loja, p) => loja.opcoes.filter((o) => (o.produto_id ? o.produto_id === p.id : o.categoria_id === p.categoria_id));

// Junta a sacola com o cardápio de agora: preço novo, produto que acabou, opção que saiu
// km = resposta de useTaxaKm: a taxa do endereço, quando o bairro cobra pela distância
export function contas(loja, sacola, dados, km) {
  const itens = sacola.map((l) => {
    const produto = loja.produtos.find((p) => p.id === l.produto_id), opcoes = produto ? opcoesDe(loja, produto).filter((o) => l.opcoes.includes(o.id)) : [];
    return { ...l, produto, opcoes: opcoes.map((o) => o.id), detalhes: [...opcoes.map((o) => o.nome), l.obs].filter(Boolean).join(', '), valor: produto ? (produto.preco + opcoes.reduce((s, o) => s + o.preco, 0)) * l.qtd : 0 };
  });
  const endereco = dados.tipo === 'entrega' ? dados.enderecos[dados.atual] : null, bairro = endereco && loja.bairros.find((b) => b.id === endereco.bairro_id);
  const subtotal = itens.reduce((s, i) => s + i.valor, 0), semTaxa = !!bairro?.por_km && km?.taxa == null, taxa = bairro?.por_km ? km?.taxa ?? 0 : bairro?.taxa ?? 0;
  return { itens, endereco, bairro, subtotal, taxa, sem_taxa: semTaxa, km, total: subtotal + taxa, quantidade: itens.reduce((s, i) => s + i.qtd, 0), acabou: itens.filter((i) => !i.produto),
    falta_minimo: dados.tipo === 'entrega' ? Math.max(0, loja.minimo - subtotal) : 0,
    // Já dá para ir direto para "Confira o pedido"?
    sei_onde: !!dados.nome && !!dados.telefone && (dados.tipo === 'retirada' ? loja.buscar : !!bairro) };
}

// Pergunta ao restaurante a taxa de um endereço, se o bairro dele cobra pela distância. Devolve { precisa, taxa, erro, tentar }
export function useTaxaKm(loja, endereco) {
  const bairro = endereco && loja?.bairros?.find((b) => b.id === Number(endereco.bairro_id)), precisa = !!(bairro?.por_km && endereco.rua.trim() && endereco.numero.trim());
  const chave = precisa ? JSON.stringify({ bairro_id: bairro.id, rua: endereco.rua.trim(), numero: endereco.numero.trim() }) : '', [r, mudar] = useState(null), [vez, tentar] = useState(0);
  useEffect(() => { // a loja mudou (outra taxa?): pergunta de novo, sem apagar a resposta que já está na tela
    if (!chave) return; let vivo = true;
    const espera = setTimeout(() => pedir('/taxa', JSON.parse(chave)).then((x) => vivo && mudar({ chave, taxa: x.taxa }), (e) => vivo && mudar({ chave, erro: e.message })), 300);
    return () => { vivo = false; clearTimeout(espera); };
  }, [chave, loja, vez]);
  const atual = r?.chave === chave ? r : null;
  return { precisa, taxa: atual?.taxa ?? null, erro: atual?.erro || '', tentar: () => { mudar(null); tentar((v) => v + 1); } };
}

// ---------- Partes que se repetem ----------
export const Topo = ({ titulo, volta }) => { const { ir } = usePagina(); return html`<header class="tela-topo loja-topo"><button type="button" class="botao claro redondo" aria-label="Voltar" onClick=${() => ir(volta)}><${Icone} nome="voltar" /></button><h1 class="cresce">${titulo}</h1></header>`; };
export const WhatsApp = ({ classe = 'claro largo', children }) => { const { loja } = usePagina(); return loja?.whatsapp ? html`<a class=${'botao ' + classe} href=${'https://wa.me/55' + loja.whatsapp} target="_blank" rel="noopener"><${Icone} nome="telefone" t="1.15" />${children || 'Falar com o restaurante'}</a>` : null; };
// Quem está vendendo (a lei pede nome, CNPJ, endereço e contato em venda pela internet). semLink: já está na página Privacidade
export function Empresa({ semLink }) {
  const { loja } = usePagina(), e = loja.empresa || {};
  return html`<footer class=${'suave empresa ' + (semLink ? '' : 'no-fim')} style="overflow-wrap:anywhere"><p><b>${e.razao_social || loja.nome}</b></p>
    ${e.cnpj && html`<p>CNPJ ${e.cnpj}</p>`}${e.endereco && html`<p>${e.endereco}</p>`}${e.telefone && html`<p>Telefone <a href=${'tel:+55' + e.telefone}>${Formatos.mascara('telefone', e.telefone)}</a></p>`}
    ${!semLink && html`<p><a href="#privacidade">Privacidade e seus dados</a></p>`}</footer>`;
}
export const Linha = ({ nome, valor, classe = '' }) => html`<div class=${'loja-linha ' + classe}><span>${nome}</span><span class="valor">${typeof valor === 'number' ? reais(valor) : valor}</span></div>`;
export const Horarios = ({ lista }) => html`<div class="cartao coluna" style="gap:.4rem"><h2>Horário de atendimento</h2>${lista.map((h) => html`<${Linha} key=${h.dias} nome=${h.dias} valor=${h.horas} classe=${h.horas === 'Fechado' ? 'suave' : ''} />`)}</div>`;
