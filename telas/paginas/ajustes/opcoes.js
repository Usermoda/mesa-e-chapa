// AJUSTES > CARDÁPIO > OPÇÕES: "Sem cebola", "Sem gelo", "Bacon extra"
// Uma opção vale para a categoria inteira (produto_id vazio) ou só para um produto.
import { html, useState, api, recado, reais, centavos, paraCampo, semAcento, Acao, Campo, CampoDinheiro, Lista, Janela, Confirmar } from '/base.js';
import { Icone } from '/icones.js';
import { Ficha } from '/paginas/ajustes/comum.js';

export const dinheiro = (t, nome) => { const c = centavos(t); if (c === null) throw new Error(`${nome}: digite um valor, como 12,50.`); return c; };
const comPreco = (o) => o.nome + (o.preco > 0 ? ` + ${reais(o.preco)}` : '');

// ---------- Sugestões prontas ----------
// [palavras que aparecem no nome da categoria, opções]. Vale a primeira que combinar.
const SUGESTOES = [
  [/bebida|suco|refri|cerveja|drink|drinque|vinho|agua/, ['Sem gelo', 'Com gelo', 'Com limão', 'Copo extra']],
  [/pizza/, ['Sem cebola', 'Sem azeitona']],
  [/lanche|burg|sandu|hot ?dog|cachorro|\bxis\b/, ['Sem cebola', 'Sem salada', 'Sem ervilha', 'Sem milho', 'Sem maionese']],
  [/doce|sobremesa|sorvete|\bbolo|acai/, ['Sem calda', 'Para dividir']],
  [/prato|almoco|marmita|minuta|carne|grelhad/, ['Sem cebola', 'Sem sal', 'Bem passado']],
];
export const sugestoesPara = (categoria) => SUGESTOES.find(([palavras]) => palavras.test(semAcento(categoria)))?.[1] || ['Sem cebola', 'Sem sal'];

const Prontas = ({ a, categoria, classe = '', pronto }) => html`<${Acao} classe=${classe} aria-label=${'Criar opções prontas em ' + categoria.nome} fazer=${async () => {
  try { for (const nome of sugestoesPara(categoria.nome)) await api('/cadastro/opcoes', { nome, preco: 0, categoria_id: categoria.id }); } finally { await a.recarregar(); }
  recado('Opções criadas'); pronto?.();
}}><${Icone} nome="certo" t="1.1" />Criar opções prontas<//>`;

// Aparece logo depois de criar uma categoria
export const OferecerOpcoes = ({ a, categoria, fechar }) => html`<${Janela} titulo=${'Opções de ' + categoria.nome} fechar=${fechar} pe=${html`<div class="linha quebra">
    <button type="button" class="botao claro grande cresce" onClick=${fechar}>Agora não</button><${Prontas} a=${a} categoria=${categoria} classe="grande cresce" pronto=${fechar} /></div>`}>
  <p>Quer criar estas escolhas para o cliente? Elas não mudam o preço, e você pode mudar ou apagar depois.</p>
  <div class="linha quebra" style="gap:.5rem">${sugestoesPara(categoria.nome).map((nome) => html`<span class="etiqueta verde" style="font-size:1rem;padding:.35rem .8rem">${nome}</span>`)}</div><//>`;

// ---------- Copiar as opções de outra categoria ----------
// Só as gerais, que valem para a categoria inteira. As que são "só de um produto" ficam de fora.
const geraisDe = (opcoes, categoria) => opcoes.filter((o) => !o.produto_id && o.categoria_id === categoria.id);
// O que a outra categoria tem e esta ainda não. Compara o nome sem acento e sem maiúsculas, para nada ficar repetido.
const nomeIgual = (o) => semAcento(o.nome).trim();
function faltamAqui(opcoes, de, para) {
  const vistos = new Set(geraisDe(opcoes, para).map(nomeIgual));
  return geraisDe(opcoes, de).filter((o) => !vistos.has(nomeIgual(o)) && vistos.add(nomeIgual(o)));
}

function CopiarOpcoes({ a, categoria, fechar }) {
  const { categorias, opcoes } = a.dados, outras = categorias.filter((c) => c.id !== categoria.id && geraisDe(opcoes, c).length);
  const faltam = (c) => faltamAqui(opcoes, c, categoria);
  const [de, mudarDe] = useState(() => (outras.find((c) => faltam(c).length) || outras[0]).id), [fora, mudarFora] = useState([]); // fora: as que a pessoa desmarcou
  const origem = outras.find((c) => c.id === Number(de)), lista = origem ? faltam(origem) : [], repetidas = origem ? geraisDe(opcoes, origem).length - lista.length : 0;
  const levar = lista.filter((o) => !fora.includes(o.id)), quantas = (n) => (n === 1 ? '1 opção' : `${n} opções`);
  const copiar = async () => {
    // Se a rede cair no meio, a tela recarrega e só sobram na lista as que ainda faltam
    try { for (const o of levar) await api('/cadastro/opcoes', { nome: o.nome, preco: o.preco, categoria_id: categoria.id }); } finally { await a.recarregar(); }
    recado(`${quantas(levar.length)} ${levar.length === 1 ? 'copiada' : 'copiadas'} para ${categoria.nome}`); fechar();
  };
  return html`<${Janela} titulo=${'Copiar opções para ' + categoria.nome} fechar=${fechar} pe=${html`<${Acao} classe="grande largo" disabled=${!levar.length} fazer=${copiar}>${levar.length ? `Copiar ${quantas(levar.length)}` : 'Nada para copiar'}<//>`}>
    <${Lista} nome="Copiar de" valor=${de} mudar=${(v) => { mudarDe(v); mudarFora([]); }} opcoes=${outras.map((c) => [c.id, c.nome])} />
    ${lista.length > 0 && html`<div role="group" aria-label="Opções para copiar">${lista.map((o) => html`<label key=${o.id} class="linha" style="border-bottom:1px solid var(--fio);padding:.6rem 0;cursor:pointer"><input type="checkbox" style="width:1.4rem;height:1.4rem;flex:none" checked=${!fora.includes(o.id)} onChange=${(e) => mudarFora(e.target.checked ? fora.filter((x) => x !== o.id) : [...fora, o.id])} /><span class="cresce forte">${comPreco(o)}</span></label>`)}</div>`}
    ${repetidas > 0 && html`<p class="suave">${lista.length ? `${quantas(repetidas)} de ${origem.nome} já ${repetidas === 1 ? 'existe' : 'existem'} em ${categoria.nome} e não ${repetidas === 1 ? 'aparece' : 'aparecem'} aqui.` : `${categoria.nome} já tem todas as opções de ${origem.nome}.`}</p>`}
    ${lista.length > 0 && html`<p class="suave">Depois de copiar, cada categoria tem o seu preço: mudar em uma não muda na outra.</p>`}<//>`;
}

// ---------- Aba Opções ----------
export function Opcoes({ a }) {
  const { categorias, opcoes, produtos } = a.dados; const [aberta, abrir] = useState(null), [copiando, copiar] = useState(null); // aberta: { categoria, item }; copiando: a categoria que vai receber
  if (!categorias.length) return html`<p class="aviso">Primeiro crie uma categoria, como Lanches ou Bebidas.</p>`;
  const botao = (categoria, o, texto) => html`<button key=${o.id} type="button" class="escolha" aria-label=${'Mudar ' + o.nome} onClick=${() => abrir({ categoria, item: o })}>${texto}</button>`;
  return html`<div class="aj-blocos">${categorias.map((c) => {
      const gerais = geraisDe(opcoes, c), temDeOnde = categorias.some((x) => x.id !== c.id && geraisDe(opcoes, x).length);
      const doProduto = produtos.filter((p) => p.categoria_id === c.id).flatMap((p) => opcoes.filter((o) => o.produto_id === p.id).map((o) => [p, o]));
      return html`<section key=${c.id} class="cartao coluna" aria-label=${'Opções de ' + c.nome}><div class="linha entre quebra"><h3>${c.nome}</h3><div class="linha quebra" style="gap:.5rem">
            ${temDeOnde && html`<button type="button" class="botao claro" aria-label=${'Copiar de outra categoria para ' + c.nome} onClick=${() => copiar(c)}>Copiar de outra</button>`}
            <button type="button" class="botao claro" aria-label=${'Criar opção em ' + c.nome} onClick=${() => abrir({ categoria: c })}><${Icone} nome="mais" t="1.1" />Criar opção</button></div></div>
        ${gerais.length ? html`<div class="linha quebra" style="gap:.5rem">${gerais.map((o) => botao(c, o, comPreco(o)))}</div>`
          : html`<div class="aviso coluna"><div>${c.nome} não tem opções. Na hora do pedido, não aparece nada para escolher.<div style="font-weight:450">Sugestão: ${sugestoesPara(c.nome).join(', ')}.</div></div><${Prontas} a=${a} categoria=${c} /></div>`}
        ${doProduto.length > 0 && html`<div class="coluna" style="gap:.5rem"><span class="suave forte">Só de um produto</span><div class="linha quebra" style="gap:.5rem">${doProduto.map(([p, o]) => botao(c, o, `${p.nome}: ${comPreco(o)}`))}</div></div>`}</section>`;
    })}</div>
    ${aberta && html`<${FichaOpcao} a=${a} ...${aberta} fechar=${() => abrir(null)} />`}
    ${copiando && html`<${CopiarOpcoes} a=${a} categoria=${copiando} fechar=${() => copiar(null)} />`}`;
}

function FichaOpcao({ a, categoria, item, fechar }) {
  const produtos = a.dados.produtos.filter((p) => p.categoria_id === categoria.id);
  return html`<${Ficha} a=${a} tabela="opcoes" item=${item} titulo=${item ? 'Mudar opção' : `Nova opção de ${categoria.nome}`} fechar=${fechar}
    inicial=${{ nome: item?.nome || '', preco: item ? paraCampo(item.preco) : '0,00', produto_id: item?.produto_id || '' }} apagar=${`A opção ${item?.nome} não vai mais aparecer.`}
    montar=${(f) => ({ nome: f.nome.trim(), preco: dinheiro(f.preco, 'Preço'), categoria_id: categoria.id, produto_id: Number(f.produto_id) || null })}
    campos=${(f, m) => html`<${Campo} nome="Nome" ajuda="Exemplo: Sem cebola." valor=${f.nome} mudar=${m('nome')} maxlength="60" />
      <${CampoDinheiro} nome="Quanto cobra a mais? (R$)" ajuda="Deixe 0,00 se não cobra." valor=${f.preco} mudar=${m('preco')} />
      <${Lista} nome="Vale para" valor=${f.produto_id} mudar=${m('produto_id')} opcoes=${[['', `Todos de ${categoria.nome}`], ...produtos.map((p) => [p.id, `Só ${p.nome}`])]} />`} />`;
}

// ---------- As opções dentro da ficha do produto ----------
// Produto que já existe: cria e apaga na hora. Produto novo: a lista "novas" espera o produto ser salvo.
//   rascunho = { nome, preco, todos } enquanto a pessoa digita uma opção; null = fechado
export function OpcoesDoProduto({ a, item, categoria, novas, mudarNovas, rascunho, mudarRascunho }) {
  const [apagando, perguntar] = useState(null);
  const { opcoes } = a.dados, daCategoria = opcoes.filter((o) => !o.produto_id && o.categoria_id === categoria.id), soDele = item ? opcoes.filter((o) => o.produto_id === item.id) : novas;
  const criar = async () => {
    const nome = rascunho.nome.trim(), preco = dinheiro(rascunho.preco, 'Quanto cobra a mais');
    if (!nome) throw new Error('Digite o nome da opção.');
    if (rascunho.todos) await api('/cadastro/opcoes', { nome, preco, categoria_id: categoria.id });
    else if (item) await api('/cadastro/opcoes', { nome, preco, produto_id: item.id });
    else mudarNovas([...novas, { nome, preco }]);
    mudarRascunho(null); await a.recarregar();
  };
  const linha = (o, sub, apagar) => html`<div class="linha" style="border-bottom:1px solid var(--fio);padding:.35rem 0"><div class="cresce"><div class="forte">${comPreco(o)}</div><small class="suave">${sub}</small></div>
    <button type="button" class="botao claro redondo" aria-label=${'Apagar opção ' + o.nome} onClick=${apagar}><${Icone} nome="lixo" t="1.1" /></button></div>`;
  return html`<section class="coluna" style="gap:.5rem" aria-label="Opções do produto"><div class="linha entre"><h3>Opções</h3>
      ${!rascunho && html`<button type="button" class="botao claro" onClick=${() => mudarRascunho({ nome: '', preco: '0,00', todos: false })}><${Icone} nome="mais" t="1.1" />Criar opção</button>`}</div>
    ${rascunho && html`<div class="cartao coluna" style="background:var(--fundo);box-shadow:none">
      <${Campo} nome="Qual opção?" placeholder="Exemplo: Sem cebola" maxlength="60" autocomplete="off" valor=${rascunho.nome} mudar=${(nome) => mudarRascunho({ ...rascunho, nome })} />
      <${CampoDinheiro} nome="Quanto cobra a mais? (R$)" valor=${rascunho.preco} mudar=${(preco) => mudarRascunho({ ...rascunho, preco })} />
      <div class="linha quebra" role="group" aria-label="Vale para" style="gap:.5rem">${[[false, 'Só este produto'], [true, `Todos de ${categoria.nome}`]].map(([v, t]) => html`<button type="button" class="escolha cresce" aria-pressed=${rascunho.todos === v} onClick=${() => mudarRascunho({ ...rascunho, todos: v })}>${t}</button>`)}</div>
      <div class="aj-botoes"><button type="button" class="botao claro" onClick=${() => mudarRascunho(null)}>Desistir</button><${Acao} fazer=${criar}>Criar<//></div></div>`}
    ${!daCategoria.length && !soDele.length && !rascunho && html`<p class="aviso">Sem opções. Na hora do pedido, não aparece nada para escolher.</p>`}
    <div>${soDele.map((o) => linha(o, 'Só este produto', () => (item ? perguntar(o) : mudarNovas(novas.filter((x) => x !== o)))))}
      ${daCategoria.map((o) => linha(o, `Todos de ${categoria.nome}`, () => perguntar(o)))}</div>
    ${apagando && html`<${Confirmar} titulo="Apagar opção?" botao="Apagar opção" fechar=${() => perguntar(null)}
      texto=${apagando.produto_id ? `${apagando.nome} não vai mais aparecer neste produto.` : `${apagando.nome} não vai mais aparecer em nenhum produto de ${categoria.nome}.`}
      fazer=${async () => { await api('/cadastro/opcoes/' + apagando.id, null, 'DELETE'); await a.recarregar(); }} />`}</section>`;
}
