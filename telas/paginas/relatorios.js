// =====================================================================
// RELATÓRIOS: quanto vendeu, o que mais saiu e como o caixa fechou. A aba Estoque está em relatorio-estoque.js
// =====================================================================
import { html, useState, useDados, useApp, api, recado, reais, dataHora, hoje, Campo, Confirmar, Janela, Espera } from '/base.js';
import { Icone } from '/icones.js';
import { RelatorioEstoque, planilhaEstoque } from '/paginas/relatorio-estoque.js';

// Tela grande: três colunas que ocupam a altura toda, e cada lista rola por dentro.
// Telas menores: os cartões ficam um embaixo do outro e só o meio rola.
const ESTILO = `
.rel-periodo { min-width: 0; display: flex; gap: .5rem; overflow-x: auto; padding: 2px; scrollbar-width: none; } .rel-periodo .escolha { flex: none; }
.rel-numeros { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(46%, 7.6rem), 1fr)); gap: .7rem; flex: none; } .rel-numeros > div { padding: .7rem .9rem; } .rel-numeros .valor { font-size: 1.35rem; font-weight: 750; line-height: 1.15; letter-spacing: -.02em; } .rel-numeros .total { font-size: 2rem; } .rel-numeros .suave { font-size: .92rem; }
.rel-numeros .rel-principal { grid-column: span 2; } .letra-enorme .rel-numeros .rel-principal { grid-column: 1 / -1; }
.rel-dinheiros { grid-template-columns: repeat(auto-fit, minmax(min(46%, 7.8rem), 1fr)); } .rel-dinheiros .valor:not(.total) { font-size: 1.12rem; line-height: 1.35; } .letra-enorme .rel-dinheiros { grid-template-columns: repeat(auto-fit, minmax(min(100%, 9.5rem), 1fr)); }
@media (max-width: 760px) { .rel-dinheiros > :last-child { grid-column: 1 / -1; } }
.rel-corpo { display: flex; flex-direction: column; gap: .8rem; } .rel-grade { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr)); gap: .8rem; align-items: start; } .rel-coluna { display: flex; flex-direction: column; gap: .8rem; min-width: 0; }
.rel-linha { display: flex; align-items: center; justify-content: space-between; gap: .3rem 1rem; flex-wrap: wrap; border-bottom: 1px solid var(--fio); padding: .55rem 0; } .rel-linha > :first-child { overflow-wrap: anywhere; min-width: 0; } .rel-linha:last-child { border-bottom: 0; }
@media (min-width: 1181px) and (min-height: 621px) {
  html:not(.letra-enorme) .rel-corpo { height: 100%; } html:not(.letra-enorme) .rel-grade { flex: 1; min-height: 0; grid-template-columns: repeat(3, minmax(0, 1fr)); grid-template-rows: minmax(0, 1fr); align-items: stretch; }
  html:not(.letra-enorme) .rel-coluna { min-height: 0; overflow-y: auto; } html:not(.letra-enorme) .rel-coluna > .cartao { flex: none; } html:not(.letra-enorme) .rel-coluna > .rel-cheio { flex: 0 1 auto; min-height: 0; display: flex; flex-direction: column; } html:not(.letra-enorme) .rel-cheio .rel-lista { min-height: 0; overflow-y: auto; padding-right: .3rem; } }
@media (max-width: 760px) { .rel-periodo { order: 2; flex-basis: 100%; } .rel-datas { order: 3; } .rel-numeros > div { padding: .6rem .8rem; } .rel-numeros .valor { font-size: 1.2rem; } .rel-numeros .total { font-size: 1.8rem; } }`;

export const DIA = (s) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;
// Conta dias para trás a partir de hoje, no formato 2026-12-28
function diasAtras(n) { const d = new Date(), z = (x) => String(x).padStart(2, '0'); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; }
export const PERIODOS = [['hoje', 'Hoje', () => [hoje(), hoje()]], ['ontem', 'Ontem', () => [diasAtras(1), diasAtras(1)]], ['semana', '7 dias', () => [diasAtras(6), hoje()]], ['mes', 'Este mês', () => [hoje().slice(0, 8) + '01', hoje()]]];
const TIPOS = { mesa: 'Mesas', balcao: 'Balcão', entrega: 'Entrega', retirada: 'Retirada' };
const nomeVenda = (v, palavra) => (v.tipo === 'mesa' ? `${palavra} ${v.mesa}` : { balcao: 'Balcão', entrega: 'Entrega', retirada: 'Retirada' }[v.tipo]) + (v.canal ? ` (${v.canal} ${v.externo_numero})` : '');
const diferenca = (c) => { const d = c.contado - c.esperado; return d === 0 ? 'Certo' : d < 0 ? `Faltou ${reais(-d)}` : `Sobrou ${reais(d)}`; };

// Barra simples: o tamanho mostra a comparação e o valor fica escrito ao lado
export const Barra = ({ nome, valor, maior, children }) => html`<div style="padding:.45rem 0"><div class="linha entre"><span style="overflow-wrap:anywhere;min-width:0">${nome}</span><span class="valor">${children}</span></div><div class="rel-barra" aria-hidden="true" style="height:.6rem;margin-top:.3rem"><div style=${`height:100%;min-width:3px;background:var(--cor);border-radius:0 4px 4px 0;width:${Math.max(0, valor / maior * 100)}%`}></div></div></div>`;

// ---------- Planilha ----------
// Texto que começa com = + - @ poderia virar fórmula no Excel: ganha um ' na frente.
const celula = (v) => { if (typeof v === 'number') return String(v); let t = String(v ?? ''); if (/^\s*[=+\-@]|^[\t\r\n]/.test(t)) t = "'" + t; return /[;"\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
const valorCsv = (c) => ({ dinheiro: (c / 100).toFixed(2).replace('.', ',') }); // número feito por nós, pode ser negativo
const planilhaVendas = (r, palavra) => [['Resumo'], ['Vendas', r.resumo.vendas], ['Total vendido', valorCsv(r.resumo.total)], ['Taxas de entrega', valorCsv(r.resumo.entregas)], ['Descontos', valorCsv(r.resumo.descontos)],
    [], ['Onde vendeu', 'Vendas', 'Total'], ...r.tipos.map((t) => [TIPOS[t.nome] || t.nome, t.vendas, valorCsv(t.total)]),
    [], ['Como pagaram', 'Total'], ...r.formas.map((f) => [f.nome, valorCsv(f.total)]),
    [], ['Produtos mais vendidos (até 20)', 'Quantidade', 'Total'], ...r.produtos.map((p) => [p.nome, p.qtd, valorCsv(p.total)]),
    [], ['Últimas vendas (até 100)', 'Tipo', 'Data', 'Situação', 'Total'], ...r.ultimas.map((v) => [v.numero || '', nomeVenda(v, palavra), dataHora(v.encerrada_em), v.status === 'cancelada' ? 'Cancelada' : 'Paga', valorCsv(v.total)]),
    [], ['Fechamentos de caixa', 'Abriu', 'Fechou', 'Deveria ter', 'Contado', 'Diferença'], ...r.caixas.map((c) => [c.id, dataHora(c.aberto_em), dataHora(c.fechado_em), valorCsv(c.esperado), valorCsv(c.contado), valorCsv(c.contado - c.esperado)])];
function baixar(nome, de, ate, partes) {
  const linhas = [['Período', DIA(de), DIA(ate)], [], ...partes];
  const texto = '\ufeff' + linhas.map((l) => l.map((x) => x?.dinheiro ?? celula(x)).join(';')).join('\r\n'); // \ufeff faz o Excel ler os acentos
  const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' })); link.download = `${nome}-${de}${de === ate ? '' : `-a-${ate}`}.csv`; link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

export function Relatorios() {
  const { config } = useApp(), palavra = config.palavra_mesa;
  const [periodo, mudar] = useState('hoje'), [datas, mudarDatas] = useState([hoje(), hoje()]), [venda, abrir] = useState(null);
  const [de, ate] = periodo === 'datas' ? datas : PERIODOS.find(([k]) => k === periodo)[2]();
  const certo = de && ate && de <= ate;
  const [aba, mudarAba] = useState('vendas'), noEstoque = aba === 'estoque';
  const { dados: r, erro } = useDados(certo && !noEstoque ? `/relatorio?de=${de}&ate=${ate}` : null), { dados: e, erro: erroEstoque } = useDados(certo && noEstoque ? `/relatorio/estoque?de=${de}&ate=${ate}` : null);
  const maiorProduto = Math.max(1, ...(r?.produtos.map((p) => p.qtd) || [])), maiorForma = Math.max(1, ...(r?.formas.map((f) => f.total) || []));
  const numero = (nome, valor) => html`<div class="cartao"><div class="suave">${nome}</div><div class="valor">${valor}</div></div>`;

  return html`<div class="tela"><style>${ESTILO}</style>
    <div class="tela-topo"><h1>Relatórios</h1>
      <div class="abas" role="group" aria-label="Qual relatório"><button type="button" aria-pressed=${!noEstoque} onClick=${() => mudarAba('vendas')}>Vendas</button><button type="button" aria-pressed=${noEstoque} onClick=${() => mudarAba('estoque')}>Estoque</button></div>
      <div class="rel-periodo" role="group" aria-label="Período">${[...PERIODOS, ['datas', 'Escolher datas']].map(([k, nome]) => html`<button key=${k} type="button" class="escolha" aria-pressed=${periodo === k} onClick=${(e) => { mudar(k); e.currentTarget.scrollIntoView({ inline: 'center', block: 'nearest' }); }}>${nome}</button>`)}</div>
      <button type="button" class="botao claro" disabled=${noEstoque ? !e : !r} onClick=${() => (noEstoque ? baixar('estoque', de, ate, planilhaEstoque(e, valorCsv)) : baixar('relatorio', de, ate, planilhaVendas(r, palavra)))}><${Icone} nome="baixar" t="1.15" />Baixar planilha</button>
      ${periodo === 'datas' && html`<div class="linha rel-datas" style="flex-basis:100%"><${Campo} nome="Do dia" type="date" max=${hoje()} valor=${datas[0]} mudar=${(v) => mudarDatas([v, datas[1]])} /><${Campo} nome="Até o dia" type="date" max=${hoje()} valor=${datas[1]} mudar=${(v) => mudarDatas([datas[0], v])} /></div>`}</div>
    <div class="tela-meio">${!certo ? html`<p class="aviso">O primeiro dia precisa ser antes do último.</p>` : noEstoque ? html`<${RelatorioEstoque} r=${e} erro=${erroEstoque} />` : !r ? html`<${Espera} erro=${erro} />` : html`<div class="rel-corpo">
      <div class="rel-numeros">
        <div class="cartao rel-principal"><div class="suave">Total vendido ${de === ate ? `em ${DIA(de)}` : `de ${DIA(de)} a ${DIA(ate)}`}</div><div class="total valor">${reais(r.resumo.total)}</div></div>
        ${numero('Vendas', r.resumo.vendas)}${numero('Média por venda', reais(r.resumo.vendas ? Math.round(r.resumo.total / r.resumo.vendas) : 0))}${numero('Taxas de entrega', reais(r.resumo.entregas))}${numero('Descontos dados', reais(r.resumo.descontos))}</div>
      <div class="rel-grade">
        <div class="rel-coluna"><section class="cartao rel-cheio"><h2>Mais vendidos</h2><div class="rel-lista">${r.produtos.map((p) => html`<${Barra} key=${p.nome} nome=${p.nome} valor=${p.qtd} maior=${maiorProduto}><b>${p.qtd}</b> <span class="suave">${reais(p.total)}</span><//>`)}
          ${!r.produtos.length && html`<p class="suave" style="padding-top:.5rem">Nenhuma venda paga neste período.</p>`}</div></section></div>
        <div class="rel-coluna">
          ${r.formas.length > 0 && html`<section class="cartao"><h2>Como pagaram</h2>${r.formas.map((f) => html`<${Barra} key=${f.nome} nome=${f.nome} valor=${f.total} maior=${maiorForma}><b>${reais(f.total)}</b><//>`)}</section>`}
          ${r.tipos.length > 0 && html`<section class="cartao"><h2>Onde vendeu</h2>${r.tipos.map((t) => html`<div key=${t.nome} class="rel-linha"><span>${TIPOS[t.nome] || t.nome} (${t.vendas})</span><b class="valor">${reais(t.total)}</b></div>`)}</section>`}
          <section class="cartao"><h2>Fechamentos de caixa</h2>${r.caixas.map((c) => html`<div key=${c.id} class="rel-linha"><div class="cresce" style="flex-basis:9rem"><b>${dataHora(c.fechado_em)}</b><div class="suave">Deveria ter ${reais(c.esperado)}. Contado ${reais(c.contado)}.</div></div><span class=${'etiqueta ' + (c.contado === c.esperado ? 'verde' : c.contado < c.esperado ? 'vermelha' : 'amarela')}>${diferenca(c)}</span></div>`)}
            ${!r.caixas.length && html`<p class="suave" style="padding-top:.5rem">Nenhum caixa fechado neste período.</p>`}</section></div>
        <div class="rel-coluna"><section class="cartao rel-cheio"><h2>Últimas vendas</h2><div class="rel-lista">${r.ultimas.map((v) => html`<div key=${v.id} class="rel-linha" style="flex-wrap:nowrap"><div class="cresce"><b>${nomeVenda(v, palavra)}</b> ${v.numero > 0 && html`<span class="suave">nº ${v.numero}</span>`}<div class="suave" style="font-size:.92rem">${dataHora(v.encerrada_em)}</div>${v.status === 'cancelada' && html`<span class="etiqueta vermelha">Cancelada</span>`}</div>
            <b class="valor" style=${v.status === 'cancelada' ? 'text-decoration:line-through' : ''}>${reais(v.total)}</b><button type="button" class="botao claro" aria-label=${`Ver ${nomeVenda(v, palavra)}${v.numero ? ` ${v.numero}` : ''}`} onClick=${() => abrir(v.id)}>Ver</button></div>`)}
          ${!r.ultimas.length ? html`<p class="suave" style="padding-top:.5rem">Nenhuma venda.</p>` : r.ultimas.length === 100 && html`<p class="suave" style="padding-top:.6rem">Aqui aparecem as 100 últimas.</p>`}</div></section></div>
      </div></div>`}</div>
    ${venda && html`<${Venda} id=${venda} palavra=${palavra} fechar=${() => abrir(null)} />`}</div>`;
}

// ---------- Uma venda aberta por cima da tela ----------
function Venda({ id, palavra, fechar }) {
  const { dados: v, erro, recarregar } = useDados('/vendas/' + id);
  const [cancelando, perguntar] = useState(false), [falha, porFalha] = useState('');
  const cancelar = async (motivo) => { porFalha(''); try { await api(`/vendas/${id}/cancelar`, { motivo }); await recarregar(); recado('Venda cancelada'); } catch (e) { porFalha(e.message); } };
  const linha = (nome, valor) => html`<div class="rel-linha"><span>${nome}</span><span class="valor">${valor}</span></div>`;
  return html`<${Janela} titulo=${v ? `${nomeVenda(v, palavra)}${v.rotulo && `, nº ${v.rotulo}`}` : 'Venda'} fechar=${fechar} pe=${v && v.status !== 'cancelada' && !v.canal && html`${falha && html`<p class="aviso erro" role="alert">${falha}</p>`}<button type="button" class="botao perigo largo" onClick=${() => perguntar(true)}><${Icone} nome="cancelar" t="1.15" />Cancelar esta venda</button>`}>${!v ? html`<${Espera} erro=${erro} />` : html`
    <p class="suave">${dataHora(v.encerrada_em || v.aberta_em)}</p>
    ${v.status === 'cancelada' && html`<p class="aviso erro">Cancelada. ${v.motivo_cancelamento}</p>`}
    <div>${v.itens.map((i) => html`<div key=${i.id} class="rel-linha" style=${i.cancelado_em ? 'text-decoration:line-through' : ''}><span>${i.qtd} x ${i.nome}${i.detalhes && html`<div class="suave">${i.detalhes}</div>`}</span><span class="valor">${reais(i.preco * i.qtd)}</span></div>`)}
      ${v.servico > 0 && linha('Serviço', reais(v.servico))}${v.taxa_entrega > 0 && linha('Entrega', reais(v.taxa_entrega))}${v.ajuste_canal !== 0 && linha(`Taxas e descontos ${v.canal}`, reais(v.ajuste_canal))}${v.cupom?.desconto > 0 && linha(v.cupom.nome, reais(-v.cupom.desconto))}${v.desconto > 0 && linha('Desconto', reais(-v.desconto))}
      <div class="rel-linha total"><span>Total</span><span class="valor">${reais(v.total)}</span></div>
      ${v.pagamentos.map((p) => linha(`Pago: ${p.forma}`, reais(p.valor)))}${v.pago_online > 0 && linha(`Pago no ${v.canal}`, reais(v.pago_online))}</div>
    ${v.status !== 'cancelada' && v.canal && html`<p class="suave">Este pedido é do ${v.canal}. Para cancelar, use o aplicativo.</p>`}
    ${cancelando && html`<${Confirmar} titulo="Cancelar esta venda?" texto=${`Devolva ${reais(v.pago)} ao cliente. Os produtos voltam para o estoque.`} botao="Cancelar a venda" pedirMotivo fechar=${() => perguntar(false)} fazer=${cancelar} />`}`}<//>`;
}
