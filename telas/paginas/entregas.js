// =====================================================================
// ENTREGAS: onde está cada pedido, do aplicativo até a casa do cliente
// =====================================================================
import { html, useState, api, useDados, useApp, pode, reais, hora, telefone, recado, Acao, Confirmar, Espera } from '/base.js';
import { Receber } from '/paginas/receber.js';

// Colunas da tela: [etapa, nome, cor do fundo, cor da letra]
const COLUNAS = [
  ['novo', 'Chegou do aplicativo', 'var(--laranja)', '#FFF'],
  ['cozinha', 'Na cozinha', 'var(--amarelo)', 'var(--texto)'],
  ['rua', 'Saiu para entrega', 'var(--azul)', '#FFF'],
  ['entregue', 'Entregue', '#D5EEE1', 'var(--texto)'],
];

export function Entregas() {
  const { dados, erro, recarregar } = useDados('/entregas');
  const [receber, abrirReceber] = useState(null);   // { venda, entregar } entregar = marcar como entregue depois de receber
  const [cancelar, abrirCancelar] = useState(null);
  if (!dados) return html`<${Espera} erro=${erro} />`;

  const andar = async (v, para) => { await api('/entregas/' + v.id, { para }); await recarregar(); };
  // Só marca como entregue quando está tudo pago. Se falta, abre o Receber antes.
  const entregar = async (v) => { if (v.falta > 0) abrirReceber({ venda: v, entregar: true }); else { await andar(v, 'entregue'); recado(`Pedido ${v.id} entregue.`); } };
  const recebeu = async () => {
    const { venda, entregar: marcar } = receber; abrirReceber(null);
    try {
      const v = await api('/vendas/' + venda.id); // confere no servidor quanto ainda falta
      if (marcar && v.falta === 0 && v.entrega_status !== 'entregue') { await andar(v, 'entregue'); recado(`Pedido ${v.id} entregue.`); } else await recarregar();
    } catch (e) { recado(e.message, true); }
  };
  const acoes = { andar, entregar, receber: (venda) => abrirReceber({ venda, entregar: false }), cancelar: abrirCancelar };

  return html`<div class="coluna">
    <style>.entregas-colunas { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr)); gap: 1rem; align-items: start; }</style>
    <h1>Onde está cada pedido?</h1>
    ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}
    <div class="entregas-colunas">${COLUNAS.map(([etapa, nome, fundo, letra]) => {
      // O pedido mais antigo fica em cima; nos entregues, o mais novo
      const lista = dados.filter((v) => v.entrega_status === etapa); if (etapa !== 'entregue') lista.reverse();
      return html`<section key=${etapa} class="coluna" aria-label=${nome}><h2 style=${`padding:.7rem 1rem;border-radius:var(--raio);background:${fundo};color:${letra}`}>${nome} (${lista.length})</h2>
        ${lista.length === 0 && html`<p class="suave" style="padding:0 1rem">Nenhum pedido.</p>`}
        ${lista.map((v) => html`<${Pedido} key=${v.id} v=${v} acoes=${acoes} />`)}</section>`;
    })}</div>
    ${receber && html`<${Receber} venda=${receber.venda} fechar=${() => { abrirReceber(null); recarregar(); }} pronto=${recebeu} />`}
    ${cancelar && html`<${Confirmar} titulo=${`Cancelar o pedido ${cancelar.id}?`} texto=${cancelar.pago > 0 ? `O cliente já pagou ${reais(cancelar.pago)}. Devolva o dinheiro para ele.` : 'A cozinha recebe o aviso do cancelamento.'} botao="Cancelar pedido" pedirMotivo fechar=${() => abrirCancelar(null)}
      fazer=${async (motivo) => { try { await api(`/vendas/${cancelar.id}/cancelar`, { motivo }); await recarregar(); recado('Pedido cancelado.'); } catch (e) { recado(e.message, true); } }} />`}
  </div>`;
}

// Quanto cobrar e quanto troco levar
function Pagamento({ v }) {
  if (v.falta === 0) return html`<div class="forte" style="color:#0B6B45">${v.pago_online > 0 ? 'Já pagou no aplicativo' : 'Já está pago'}</div>`;
  const troco = v.troco_para - v.falta;
  return html`<div class="forte" style="color:var(--laranja)">Cobrar ${reais(v.falta)}<br />${v.pagamento_previsto}
    ${troco > 0 && html`<br />Levar ${reais(troco)} de troco (para ${reais(v.troco_para)})`}${/cart/i.test(v.pagamento_previsto) && v.tipo === 'entrega' && html`<br />Levar a máquina de cartão`}</div>`;
}

function Pedido({ v, acoes }) {
  const { eu } = useApp();
  const etapa = v.entrega_status, retirada = v.tipo === 'retirada', itens = v.itens.filter((i) => !i.cancelado_em);
  const nome = html`<div class="linha entre quebra forte" style="font-size:1.15rem;gap:0 .8rem"><h3>Pedido ${v.id}</h3><span class="valor">${reais(v.total)}</span></div>
    ${v.canal && html`<div><span class="etiqueta amarela">${v.canal} ${v.externo_numero}</span></div>`}`;
  if (etapa === 'entregue') return html`<article class="cartao coluna" aria-label=${'Pedido ' + v.id} style="gap:.3rem">${nome}<div>${v.cliente?.nome || 'Cliente'}</div><div class="suave">${retirada ? 'Veio buscar' : v.bairro}</div></article>`;
  const entregaAgora = etapa === 'rua' || (etapa === 'cozinha' && retirada);
  return html`<article class="cartao coluna" aria-label=${'Pedido ' + v.id} style="gap:.6rem;overflow-wrap:anywhere">${nome}
    <div><b>${v.cliente?.nome || 'Cliente'}</b>${v.cliente?.telefone && html`<br />${telefone(v.cliente.telefone)}`}<br /><span class="suave">Pedido feito às ${hora(v.aberta_em)}</span></div>
    <div>${retirada ? html`<b>O cliente vem buscar</b>` : html`<b>${v.bairro}</b><br />${v.endereco}`}</div>
    <div>${itens.map((i) => html`<div key=${i.id}><b>${i.qtd}x</b> ${i.nome}${i.detalhes && html`<div class="suave" style="padding-left:1.6rem">${i.detalhes}</div>`}</div>`)}</div>
    ${v.recado && html`<div><b>Recado:</b> ${v.recado}</div>`}
    <${Pagamento} v=${v} />
    ${etapa === 'novo' && html`<${Acao} classe="grande largo" fazer=${() => acoes.andar(v, 'cozinha')}>Aceitar pedido<//>`}
    ${etapa === 'cozinha' && !retirada && html`<${Acao} classe="grande largo" fazer=${() => acoes.andar(v, 'rua')}>Saiu para entrega<//>`}
    ${entregaAgora && html`<${Acao} classe="grande largo" fazer=${() => acoes.entregar(v)}>${v.falta > 0 ? 'Receber e entregar' : retirada ? 'Cliente buscou' : 'Foi entregue'}<//>`}
    ${etapa === 'cozinha' && !retirada && v.falta > 0 && html`<button type="button" class="botao claro largo" onClick=${() => acoes.receber(v)}>Já pagou? Receber agora</button>`}
    ${v.canal ? html`<p class="suave">Para cancelar, use o aplicativo ${v.canal}.</p>` : pode(eu, 'gestor') && html`<button type="button" class="botao perigo largo" onClick=${() => acoes.cancelar(v)}>Cancelar pedido</button>`}
  </article>`;
}
