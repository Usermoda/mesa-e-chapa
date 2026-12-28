// =====================================================================
// RELATÓRIOS: quanto vendeu, o que mais saiu e como o caixa fechou
// =====================================================================
import { html, useState, useDados, useApp, api, recado, reais, dataHora, hoje, Campo, Confirmar, Janela, Espera } from '/base.js';

const ESTILO = `.rel-grade { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr)); gap: 1rem; align-items: start; }
.rel-linha { display: flex; align-items: center; justify-content: space-between; gap: .3rem 1rem; flex-wrap: wrap; border-bottom: 1px solid #D5DBD8; padding: .6rem 0; } .rel-linha > :first-child { overflow-wrap: anywhere; min-width: 0; }
.rel-barra { height: .8rem; border-radius: 99px; background: #E3E9E6; overflow: hidden; margin-top: .25rem; } .rel-barra div { height: 100%; background: var(--texto); border-radius: 99px; }`;

const DIA = (s) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;
// Conta dias para trás a partir de hoje, no formato 2026-12-28
function diasAtras(n) { const d = new Date(), z = (x) => String(x).padStart(2, '0'); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; }
const PERIODOS = [['hoje', 'Hoje', () => [hoje(), hoje()]], ['ontem', 'Ontem', () => [diasAtras(1), diasAtras(1)]], ['semana', '7 dias', () => [diasAtras(6), hoje()]], ['mes', 'Este mês', () => [hoje().slice(0, 8) + '01', hoje()]]];
const TIPOS = { mesa: 'Mesas', balcao: 'Balcão', entrega: 'Entrega', retirada: 'Retirada' };
const nomeVenda = (v, palavra) => (v.tipo === 'mesa' ? `${palavra} ${v.mesa}` : { balcao: 'Balcão', entrega: 'Entrega', retirada: 'Retirada' }[v.tipo]) + (v.canal ? ` (${v.canal})` : '');
const diferenca = (c) => { const d = c.contado - c.esperado; return d === 0 ? 'Certo' : d < 0 ? `Faltou ${reais(-d)}` : `Sobrou ${reais(d)}`; };

// ---------- Planilha ----------
// Texto que começa com = + - @ poderia virar fórmula no Excel: ganha um ' na frente.
const celula = (v) => { if (typeof v === 'number') return String(v); let t = String(v ?? ''); if (/^\s*[=+\-@]|^[\t\r\n]/.test(t)) t = "'" + t; return /[;"\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
const valorCsv = (c) => ({ dinheiro: (c / 100).toFixed(2).replace('.', ',') }); // número feito por nós, pode ser negativo
function baixar(r, de, ate, palavra) {
  const linhas = [['Período', DIA(de), DIA(ate)], [], ['Resumo'], ['Vendas', r.resumo.vendas], ['Total vendido', valorCsv(r.resumo.total)], ['Taxas de entrega', valorCsv(r.resumo.entregas)], ['Descontos', valorCsv(r.resumo.descontos)],
    [], ['Onde vendeu', 'Vendas', 'Total'], ...r.tipos.map((t) => [TIPOS[t.nome] || t.nome, t.vendas, valorCsv(t.total)]),
    [], ['Como pagaram', 'Total'], ...r.formas.map((f) => [f.nome, valorCsv(f.total)]),
    [], ['Produtos mais vendidos (até 20)', 'Quantidade', 'Total'], ...r.produtos.map((p) => [p.nome, p.qtd, valorCsv(p.total)]),
    [], ['Últimas vendas (até 100)', 'Tipo', 'Data', 'Situação', 'Total'], ...r.ultimas.map((v) => [v.id, nomeVenda(v, palavra), dataHora(v.encerrada_em), v.status === 'cancelada' ? 'Cancelada' : 'Paga', valorCsv(v.total)]),
    [], ['Fechamentos de caixa', 'Abriu', 'Fechou', 'Deveria ter', 'Contado', 'Diferença'], ...r.caixas.map((c) => [c.id, dataHora(c.aberto_em), dataHora(c.fechado_em), valorCsv(c.esperado), valorCsv(c.contado), valorCsv(c.contado - c.esperado)])];
  const texto = '\ufeff' + linhas.map((l) => l.map((x) => x?.dinheiro ?? celula(x)).join(';')).join('\r\n'); // \ufeff faz o Excel ler os acentos
  const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' })); link.download = `relatorio-${de}${de === ate ? '' : `-a-${ate}`}.csv`; link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

export function Relatorios() {
  const { config } = useApp(), palavra = config.palavra_mesa;
  const [periodo, mudar] = useState('hoje'), [datas, mudarDatas] = useState([hoje(), hoje()]), [venda, abrir] = useState(null);
  const [de, ate] = periodo === 'datas' ? datas : PERIODOS.find(([k]) => k === periodo)[2]();
  const certo = de && ate && de <= ate;
  const { dados: r, erro } = useDados(certo ? `/relatorio?de=${de}&ate=${ate}` : null);
  const maior = r ? Math.max(1, ...r.produtos.map((p) => p.qtd)) : 1;

  return html`<style>${ESTILO}</style><div class="coluna" style="gap:1.1rem">
    <div class="linha entre quebra"><h1>Relatórios</h1>${r && html`<button type="button" class="botao claro" onClick=${() => baixar(r, de, ate, palavra)}>Baixar planilha</button>`}</div>
    <div class="linha quebra" role="group" aria-label="Período" style="gap:.5rem">${[...PERIODOS, ['datas', 'Escolher datas']].map(([k, nome]) => html`<button type="button" class="escolha" aria-pressed=${periodo === k} onClick=${() => mudar(k)}>${nome}</button>`)}</div>
    ${periodo === 'datas' && html`<div class="linha quebra"><${Campo} nome="Do dia" type="date" max=${hoje()} valor=${datas[0]} mudar=${(v) => mudarDatas([v, datas[1]])} /><${Campo} nome="Até o dia" type="date" max=${hoje()} valor=${datas[1]} mudar=${(v) => mudarDatas([datas[0], v])} /></div>`}
    ${!certo ? html`<p class="aviso">O primeiro dia precisa ser antes do último.</p>` : !r ? html`<${Espera} erro=${erro} />` : html`
      <div class="cartao linha entre quebra"><div><div class="suave">Total vendido ${de === ate ? `em ${DIA(de)}` : `de ${DIA(de)} a ${DIA(ate)}`}</div><div class="total valor" style="font-size:2.4rem">${reais(r.resumo.total)}</div></div>
        <div>${r.resumo.vendas === 1 ? '1 venda' : `${r.resumo.vendas} vendas`}<br />Taxas de entrega: <span class="valor">${reais(r.resumo.entregas)}</span><br />Descontos dados: <span class="valor">${reais(r.resumo.descontos)}</span></div></div>
      ${!r.resumo.vendas && html`<p class="suave">Nenhuma venda paga neste período.</p>`}
      <div class="rel-grade">
        ${r.tipos.length > 0 && html`<section class="cartao"><h2>Onde vendeu</h2>${r.tipos.map((t) => html`<div class="rel-linha"><span>${TIPOS[t.nome] || t.nome} (${t.vendas})</span><b class="valor">${reais(t.total)}</b></div>`)}</section>`}
        ${r.formas.length > 0 && html`<section class="cartao"><h2>Como pagaram</h2>${r.formas.map((f) => html`<div class="rel-linha"><span>${f.nome}</span><b class="valor">${reais(f.total)}</b></div>`)}</section>`}
        ${r.produtos.length > 0 && html`<section class="cartao"><h2>Mais vendidos</h2>${r.produtos.map((p) => html`<div style="padding:.5rem 0"><div class="linha entre"><span style="overflow-wrap:anywhere;min-width:0">${p.nome}</span><span class="valor"><b>${p.qtd}</b> <span class="suave">${reais(p.total)}</span></span></div><div class="rel-barra" aria-hidden="true"><div style=${`width:${p.qtd / maior * 100}%`}></div></div></div>`)}</section>`}
        <section class="cartao"><h2>Últimas vendas</h2>${r.ultimas.map((v) => html`<div key=${v.id} class="rel-linha"><div class="cresce" style="flex-basis:9rem"><b>${nomeVenda(v, palavra)}</b> <span class="suave">nº ${v.id}</span><div class="suave">${dataHora(v.encerrada_em)}</div>${v.status === 'cancelada' && html`<span class="etiqueta vermelha">Cancelada</span>`}</div>
          <b class="valor" style=${v.status === 'cancelada' ? 'text-decoration:line-through' : ''}>${reais(v.total)}</b><button type="button" class="botao claro" aria-label=${`Ver venda ${v.id}`} onClick=${() => abrir(v.id)}>Ver</button></div>`)}
          ${!r.ultimas.length ? html`<p class="suave">Nenhuma venda.</p>` : r.ultimas.length === 100 && html`<p class="suave" style="padding-top:.6rem">Aqui aparecem as 100 últimas.</p>`}</section>
        <section class="cartao"><h2>Fechamentos de caixa</h2>${r.caixas.map((c) => html`<div key=${c.id} class="rel-linha"><div class="cresce" style="flex-basis:9rem"><b>${dataHora(c.fechado_em)}</b><div class="suave">Deveria ter ${reais(c.esperado)}. Contado ${reais(c.contado)}.</div></div><span class=${'etiqueta ' + (c.contado === c.esperado ? '' : c.contado < c.esperado ? 'vermelha' : 'amarela')}>${diferenca(c)}</span></div>`)}
          ${!r.caixas.length && html`<p class="suave">Nenhum caixa fechado neste período.</p>`}</section>
      </div>`}
    ${venda && html`<${Venda} id=${venda} palavra=${palavra} fechar=${() => abrir(null)} />`}</div>`;
}

// ---------- Uma venda aberta por cima da tela ----------
function Venda({ id, palavra, fechar }) {
  const { dados: v, erro, recarregar } = useDados('/vendas/' + id);
  const [cancelando, perguntar] = useState(false), [falha, porFalha] = useState('');
  const cancelar = async (motivo) => { porFalha(''); try { await api(`/vendas/${id}/cancelar`, { motivo }); await recarregar(); recado('Venda cancelada'); } catch (e) { porFalha(e.message); } };
  const linha = (nome, valor) => html`<div class="rel-linha"><span>${nome}</span><span class="valor">${valor}</span></div>`;
  return html`<${Janela} titulo=${v ? `${nomeVenda(v, palavra)}, venda ${id}` : `Venda ${id}`} fechar=${fechar}>${!v ? html`<${Espera} erro=${erro} />` : html`
    <p class="suave">${dataHora(v.encerrada_em || v.aberta_em)}</p>
    ${v.status === 'cancelada' && html`<p class="aviso erro">Cancelada. ${v.motivo_cancelamento}</p>`}
    <div>${v.itens.map((i) => html`<div key=${i.id} class="rel-linha" style=${i.cancelado_em ? 'text-decoration:line-through' : ''}><span>${i.qtd} x ${i.nome}${i.detalhes && html`<div class="suave">${i.detalhes}</div>`}</span><span class="valor">${reais(i.preco * i.qtd)}</span></div>`)}
      ${v.servico > 0 && linha('Serviço', reais(v.servico))}${v.taxa_entrega > 0 && linha('Entrega', reais(v.taxa_entrega))}${v.ajuste_canal !== 0 && linha(`Taxas e descontos ${v.canal}`, reais(v.ajuste_canal))}${v.desconto > 0 && linha('Desconto', reais(-v.desconto))}
      <div class="rel-linha total"><span>Total</span><span class="valor">${reais(v.total)}</span></div>
      ${v.pagamentos.map((p) => linha(`Pago: ${p.forma}`, reais(p.valor)))}${v.pago_online > 0 && linha(`Pago no ${v.canal}`, reais(v.pago_online))}</div>
    ${falha && html`<p class="aviso erro" role="alert">${falha}</p>`}
    ${v.status !== 'cancelada' && (v.canal ? html`<p class="suave">Este pedido é do ${v.canal}. Para cancelar, use o aplicativo.</p>` : html`<button type="button" class="botao perigo largo" onClick=${() => perguntar(true)}>Cancelar esta venda</button>`)}
    ${cancelando && html`<${Confirmar} titulo="Cancelar esta venda?" texto=${`Devolva ${reais(v.pago)} ao cliente. Os produtos voltam para o estoque.`} botao="Cancelar a venda" pedirMotivo fechar=${() => perguntar(false)} fazer=${cancelar} />`}`}<//>`;
}
