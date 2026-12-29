// =====================================================================
// LOJAS: a matriz vê todas as filiais numa tela só
// =====================================================================
import { html, useState, useEffect, useApp, useDados, reais, dataHora, hoje, Campo, Janela, Espera, telefone } from '/base.js';
import { Icone } from '/icones.js';
import { PERIODOS, Barra, DIA } from '/paginas/relatorios.js';

const ESTILO = `
.lojas-topo { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(46%, 9rem), 1fr)); gap: .7rem; } .lojas-topo .valor { font-size: 1.35rem; font-weight: 750; } .lojas-topo .total { font-size: 2rem; line-height: 1.15; } .lojas-topo > :first-child { grid-column: span 2; }
.lojas-grade { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr)); gap: .8rem; }
.lojas-loja { font: inherit; color: inherit; text-align: left; cursor: pointer; display: flex; flex-direction: column; gap: .5rem; } .lojas-loja:hover { border-color: var(--cor); } .lojas-loja h2 { overflow-wrap: anywhere; } .lojas-loja .valor { font-size: 1.6rem; font-weight: 750; line-height: 1.15; }
.lojas-barra { height: .6rem; } .lojas-barra div { height: 100%; min-width: 3px; background: var(--cor); border-radius: 0 4px 4px 0; }
.lojas-linha { display: flex; justify-content: space-between; gap: 1rem; padding: .4rem 0; border-bottom: 1px solid var(--fio); } .lojas-linha:last-child { border-bottom: 0; } .lojas-linha > :first-child { overflow-wrap: anywhere; min-width: 0; }`;

// "Atualizado agora", "há 12 minutos" ou a data. s = 2026-12-29 03:10:00
function quando(s) {
  if (!s) return 'Ainda não mandou nada';
  const minutos = Math.round((Date.now() - new Date(s.replace(' ', 'T'))) / 60_000);
  return minutos < 5 ? 'Atualizado agora' : minutos < 60 ? `Atualizado há ${minutos} minutos` : `Última notícia: ${dataHora(s)}`;
}
const Situacao = ({ l }) => html`<div class="linha quebra" style="gap:.4rem">${l.visto_em && !l.atrasada && html`<span class=${'etiqueta ' + (l.caixa_aberto ? 'verde' : '')}>${l.caixa_aberto ? 'Caixa aberto' : 'Caixa fechado'}</span>`}
  ${l.atrasada && html`<span class="etiqueta amarela">${l.visto_em ? 'Sem notícias' : 'Falta ligar'}</span>`}${l.acabando > 0 && html`<span class="etiqueta vermelha">${l.acabando === 1 ? '1 produto acabando' : `${l.acabando} produtos acabando`}</span>`}</div>`;

export function Lojas() {
  const [periodo, mudar] = useState('hoje'), [datas, mudarDatas] = useState([hoje(), hoje()]), [aberta, abrir] = useState(null);
  const [de, ate] = periodo === 'datas' ? datas : PERIODOS.find(([k]) => k === periodo)[2](), certo = de && ate && de <= ate, busca = `de=${de}&ate=${ate}`;
  const { dados, erro, recarregar } = useDados(certo ? '/lojas?' + busca : null);
  // As filiais mandam os números a cada 3 minutos; esta tela olha a cada 30 segundos
  useEffect(() => { const r = setInterval(recarregar, 30_000); return () => clearInterval(r); }, [recarregar]);
  const r = dados?.total.resumo, maior = Math.max(1, ...(dados?.lojas.map((l) => l.resumo.total) || []));
  const numero = (nome, valor, classe = '') => html`<div class="cartao"><div class="suave">${nome}</div><div class=${'valor ' + classe}>${valor}</div></div>`;
  return html`<div class="tela"><style>${ESTILO}</style>
    <div class="tela-topo"><h1>Lojas</h1><div class="linha quebra" style="gap:.5rem" role="group" aria-label="Período">${[...PERIODOS, ['datas', 'Escolher datas']].map(([k, nome]) => html`<button key=${k} type="button" class="escolha" aria-pressed=${periodo === k} onClick=${() => mudar(k)}>${nome}</button>`)}</div>
      ${periodo === 'datas' && html`<div class="linha" style="flex-basis:100%"><${Campo} nome="Do dia" type="date" max=${hoje()} valor=${datas[0]} mudar=${(v) => mudarDatas([v, datas[1]])} /><${Campo} nome="Até o dia" type="date" max=${hoje()} valor=${datas[1]} mudar=${(v) => mudarDatas([datas[0], v])} /></div>`}</div>
    <div class="tela-meio">${!certo ? html`<p class="aviso">O primeiro dia precisa ser antes do último.</p>` : !dados ? html`<${Espera} erro=${erro} />` : html`<div class="coluna">
      <div class="lojas-topo">${numero(`Todas as lojas ${de === ate ? `em ${DIA(de)}` : `de ${DIA(de)} a ${DIA(ate)}`}`, reais(r.total), 'total')}${numero('Vendas', r.vendas)}${numero('Média por venda', reais(r.vendas ? Math.round(r.total / r.vendas) : 0))}${numero('Descontos dados', reais(r.descontos))}</div>
      <div class="lojas-grade">${dados.lojas.map((l) => html`<button key=${l.id} type="button" class="cartao lojas-loja" aria-label=${`Ver ${l.nome}`} onClick=${() => abrir(l.id)}>
        <div class="linha entre" style="width:100%"><h2>${l.nome}</h2>${l.id === 0 && html`<span class="etiqueta">Matriz</span>`}</div>
        <div><div class="valor">${reais(l.resumo.total)}</div><div class="suave">${l.resumo.vendas === 1 ? '1 venda' : `${l.resumo.vendas} vendas`}</div></div>
        <div class="lojas-barra" aria-hidden="true" style="width:100%"><div style=${`width:${l.resumo.total / maior * 100}%`}></div></div>
        <${Situacao} l=${l} />${l.id > 0 && html`<small class="suave">${quando(l.visto_em)}</small>`}</button>`)}</div>
      ${dados.lojas.length === 1 && html`<p class="aviso">Ainda não há filial ligada. O Admin cria em Ajustes, Matriz e filiais.</p>`}
      ${dados.total.produtos.length > 0 && html`<section class="cartao"><h2>Mais vendidos em todas as lojas</h2>${dados.total.produtos.slice(0, 10).map((p) => html`<${Barra} key=${p.nome} nome=${p.nome} valor=${p.qtd} maior=${dados.total.produtos[0].qtd}><b>${p.qtd}</b> <span class="suave">${reais(p.total)}</span><//>`)}</section>`}
      </div>`}</div>
    ${aberta !== null && html`<${UmaLoja} id=${aberta} busca=${busca} de=${de} ate=${ate} fechar=${() => abrir(null)} />`}</div>`;
}

function UmaLoja({ id, busca, de, ate, fechar }) {
  const { dados: l, erro } = useDados(`/lojas/${id}?${busca}`);
  const linha = (nome, valor) => html`<div class="lojas-linha"><span>${nome}</span><b class="valor">${valor}</b></div>`;
  return html`<${Janela} titulo=${l?.nome || 'Loja'} fechar=${fechar} largura="46rem">${!l ? html`<${Espera} erro=${erro} />` : html`
    <p class="suave">${de === ate ? `Vendas de ${DIA(de)}` : `Vendas de ${DIA(de)} a ${DIA(ate)}`}. ${quando(l.visto_em)}.</p>
    ${(l.endereco || l.telefone) && html`<p class="linha" style="gap:.5rem"><${Icone} nome="lugar" t="1.1" /><span>${[l.endereco, telefone(l.telefone)].filter(Boolean).join(', ')}</span></p>`}
    <section>${linha('Total vendido', reais(l.resumo.total))}${linha('Vendas', l.resumo.vendas)}${linha('Taxas de entrega', reais(l.resumo.entregas))}${linha('Descontos dados', reais(l.resumo.descontos))}${l.visto_em && linha('Contas abertas agora', l.abertas || 0)}</section>
    ${l.formas.length > 0 && html`<section><h3>Como pagaram</h3>${l.formas.map((f) => linha(f.nome, reais(f.total)))}</section>`}
    ${l.produtos.length > 0 && html`<section><h3>Mais vendidos</h3>${l.produtos.map((p) => linha(`${p.qtd}x ${p.nome}`, reais(p.total)))}</section>`}
    ${l.estoque?.length > 0 && html`<section><h3>Estoque</h3>${[...l.estoque].sort((a, b) => (a.estoque - a.minimo) - (b.estoque - b.minimo)).map((p) => html`<div key=${p.nome} class="lojas-linha"><span>${p.nome}</span><span>${p.estoque <= p.minimo && html`<span class="etiqueta vermelha">${p.estoque > 0 ? 'Acabando' : 'Acabou'}</span> `}<b class="valor">${p.estoque}</b></span></div>`)}</section>`}`}<//>`;
}
