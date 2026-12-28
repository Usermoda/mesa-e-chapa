// =====================================================================
// CAIXA: contas abertas, detalhe da conta e receber
// =====================================================================
import { html, useState, useEffect, useRef, api, useDados, useApp, pode, reais, centavos, paraCampo, dataHora, recado, Acao, CampoDinheiro, SimNao, Confirmar, Janela, Espera } from '/base.js';
import { Receber, AbrirCaixa, nomeConta, comErro, Erro } from '/paginas/receber.js';
import { BotaoImprimirAqui } from '/paginas/impressao-celular.js';

export function Caixa() {
  const { config, ir } = useApp();
  const { dados: contas, erro, recarregar } = useDados('/vendas/abertas'); // já vem com "quer a conta" primeiro
  const { dados: caixa, recarregar: lerCaixa } = useDados('/caixa');
  const [escolhida, escolher] = useState(null); // número da venda
  const [recebendo, receber] = useState(null);  // venda na janela de pagamento
  const [abrindo, abrir] = useState(false);
  const venda = contas?.find((v) => v.id === escolhida);

  return html`<div class="coluna">
    <style>
      .caixa-telas { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 27rem); gap: 1.2rem; align-items: start; }
      .caixa-contas { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 9.5rem), 1fr)); gap: .8rem; }
      .caixa-conta { font: inherit; cursor: pointer; min-height: 7.4rem; padding: .7rem; border-radius: var(--raio); border: 2px solid var(--amarelo); background: var(--amarelo); color: var(--texto); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .2rem; overflow-wrap: anywhere; }
      .caixa-conta.quer { background: var(--azul); border-color: var(--azul); color: #FFF; }
      .caixa-conta[aria-pressed="true"] { outline: 4px solid var(--texto); outline-offset: 3px; }
      .caixa-voltar { display: none; }
      .caixa-botoes { display: grid; grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr)); gap: .6rem; }
      /* Tela pequena: mostra a lista OU a conta */
      @media (max-width: 900px) {
        .caixa-telas { grid-template-columns: minmax(0, 1fr); } .caixa-voltar { display: inline-flex; }
        .caixa-telas.aberta .caixa-lista, .caixa-telas:not(.aberta) .caixa-detalhe { display: none; }
      }
    </style>
    ${caixa === null && html`<div class="aviso linha entre quebra"><span>O caixa está fechado.</span><button class="botao" onClick=${() => abrir(true)}>Abrir o caixa</button></div>`}
    ${caixa?.avisar && html`<div class="aviso linha entre quebra"><span>Tem muito dinheiro na gaveta. É mais seguro guardar uma parte.</span><button class="botao claro" onClick=${() => ir('fechar')}>Retirar dinheiro</button></div>`}
    <${PapeisComErro} />

    ${!contas ? html`<${Espera} erro=${erro} />` : html`<div class=${'caixa-telas' + (venda ? ' aberta' : '')}>
      <section class="coluna caixa-lista">
        <h1>${contas.length ? 'Qual conta vai pagar?' : 'Nenhuma conta aberta'}</h1>
        ${!contas.length && html`<p class="cartao">Quando alguém fizer um pedido, a conta aparece aqui.</p>`}
        <div class="caixa-contas">${contas.map((v) => html`<button key=${v.id} type="button" class=${'caixa-conta' + (v.quer_conta ? ' quer' : '')} aria-pressed=${v.id === escolhida} onClick=${() => escolher(v.id)}>
          <span class="forte" style="font-size:1.4rem">${nomeConta(v, config)}</span><span class="valor" style="font-size:1.2rem">${reais(v.falta)}</span>
          <span class="forte">${v.quer_conta ? 'Quer a conta' : v.tipo === 'balcao' ? 'Falta pagar' : v.pago > 0 ? 'Pagou uma parte' : 'Ocupada'}</span></button>`)}</div>
      </section>
      <section class="cartao caixa-detalhe">${venda ? html`<${Conta} key=${venda.id} v=${venda} voltar=${() => escolher(null)} escolher=${escolher} recarregar=${recarregar} receber=${() => receber(venda)} />`
        : html`<p class="centro suave">Toque em uma conta para ver os itens.</p>`}</section>
    </div>`}

    ${recebendo && html`<${Receber} key=${recebendo.id} venda=${recebendo} fechar=${() => { receber(null); recarregar(); }} pronto=${() => { receber(null); escolher(null); recarregar(); }} />`}
    ${abrindo && html`<${Janela} titulo="Abrir o caixa" fechar=${() => abrir(false)}><${AbrirCaixa} aoAbrir=${async () => { await lerCaixa(); abrir(false); }} /><//>`}
  </div>`;
}

// ---------- Papéis que não saíram na impressora ----------
function PapeisComErro() {
  const { dados, recarregar } = useDados('/impressoes');
  const lista = (dados?.lista || []).filter((i) => i.status === 'erro');
  if (!lista.length) return null;
  const fazer = (i, acao) => async () => { await api(`/impressoes/${i.id}/${acao}`, {}); await recarregar(); };
  return html`<section class="aviso erro coluna" role="alert"><h2>Não saiu na impressora</h2>
    ${lista.slice(0, 3).map((i) => html`<div class="linha entre quebra" key=${i.id}><div class="cresce" style="flex-basis:13rem"><div>${i.titulo}</div><div style="font-weight:400">${i.erro}</div></div>
      <div class="linha quebra"><${Acao} fazer=${fazer(i, 'de-novo')}>Imprimir de novo<//><${Acao} classe="claro" fazer=${fazer(i, 'visto')}>Já vi<//></div></div>`)}
    ${lista.length > 3 && html`<p>E mais ${lista.length - 3}.</p>`}</section>`;
}

// ---------- Detalhe de uma conta ----------
function Conta({ v, voltar, escolher, recarregar, receber }) {
  const { eu, config } = useApp();
  const [janela, abrir] = useState(null); // 'desconto' | 'mesa' | 'cancelar' | { item }
  const topo = useRef(); // no celular, leva direto para a conta (o menu ocupa o começo da tela)
  useEffect(() => { if (innerWidth <= 900) topo.current.scrollIntoView(); }, []);
  const nome = nomeConta(v, config), fechar = () => abrir(null);
  const linha = (texto, valor) => html`<div class="linha entre"><span>${texto}</span><span class="valor">${reais(valor)}</span></div>`;
  const mudarServico = async (cobrar) => { try { await api(`/vendas/${v.id}/servico`, { cobrar }); await recarregar(); } catch (e) { recado(e.message, true); } };

  return html`<div class="coluna" ref=${topo}>
    <div class="linha entre quebra"><div><h2>${nome}</h2><span class="suave">Aberta em ${dataHora(v.aberta_em)}</span></div><button type="button" class="botao claro caixa-voltar" onClick=${voltar}>Voltar</button></div>
    ${v.tipo === 'balcao' && html`<p class="aviso">A cozinha só recebe este pedido depois do pagamento.</p>`}
    <div>${v.itens.map((i) => html`<div class="linha quebra" key=${i.id} style="justify-content:flex-end;border-bottom:1px solid #D5DBD8;padding:.35rem 0">
      <div class="cresce" style="flex-basis:5.5rem;overflow-wrap:anywhere"><div style=${i.cancelado_em ? 'text-decoration:line-through' : ''}>${i.qtd}x ${i.nome}</div>
        ${i.detalhes && html`<div class="suave">${i.detalhes}</div>`}${i.cancelado_em && html`<div class="suave">Cancelado: ${i.motivo}</div>`}</div>
      ${!i.cancelado_em && html`<span class="valor">${reais(i.preco * i.qtd)}</span><button type="button" class="botao perigo" style="padding:.3rem .7rem" aria-label=${`Cancelar ${i.nome}`} onClick=${() => abrir({ item: i })}>Tirar</button>`}</div>`)}</div>

    ${(v.servico > 0 || v.desconto > 0) && linha('Itens', v.subtotal)}
    ${v.tipo === 'mesa' && Number(config.servico_pct) > 0 && html`<${SimNao} nome=${`Cobrar serviço de ${config.servico_pct}%?`} ajuda="O cliente pode escolher não pagar." valor=${v.servico_pct > 0} mudar=${mudarServico} />`}
    ${v.servico > 0 && linha(`Serviço (${v.servico_pct}%)`, v.servico)}
    ${v.desconto > 0 && linha('Desconto', -v.desconto)}
    ${v.pago > 0 && html`${linha('Total da conta', v.total)}${linha('Já pagou', -v.pago)}`}
    <div class="linha entre quebra forte" style="border-top:2px solid var(--linha);padding-top:.7rem"><span style="font-size:1.2rem">${v.pago > 0 ? 'Falta pagar' : 'Total'}</span><span class="valor" style="font-size:2.2rem;line-height:1.1">${reais(v.falta)}</span></div>

    <button type="button" class="botao grande largo" onClick=${receber}>Receber</button>
    <div class="caixa-botoes">
      <${Acao} classe="claro" fazer=${async () => { await api(`/vendas/${v.id}/imprimir`, {}); recado('A conta foi para a impressora.'); }}>Imprimir conta<//>
      <button type="button" class="botao claro" onClick=${() => abrir('desconto')}>Dar desconto</button>
      ${v.tipo === 'mesa' && html`<button type="button" class="botao claro" onClick=${() => abrir('mesa')}>Trocar de ${config.palavra_mesa.toLowerCase()}</button>`}
      ${pode(eu, 'gestor') && html`<button type="button" class="botao perigo" onClick=${() => abrir('cancelar')}>Cancelar venda</button>`}
    </div>
    <${BotaoImprimirAqui} vendaId=${v.id} />

    ${janela === 'desconto' && html`<${Desconto} v=${v} fechar=${fechar} recarregar=${recarregar} />`}
    ${janela === 'mesa' && html`<${TrocarMesa} v=${v} fechar=${fechar} aoTrocar=${async (nova) => { await recarregar(); escolher(nova.id); }} />`}
    ${janela === 'cancelar' && html`<${Confirmar} titulo=${`Cancelar ${nome}?`} botao="Cancelar a venda" pedirMotivo fechar=${fechar}
      texto=${v.pagamentos.length ? `Todos os itens serão cancelados. Devolva ao cliente ${reais(v.pagamentos.reduce((s, p) => s + p.valor, 0))} que ele já pagou.` : 'Todos os itens serão cancelados. Não dá para desfazer.'}
      fazer=${async (motivo) => { await api(`/vendas/${v.id}/cancelar`, { motivo }); recado('Venda cancelada.'); recarregar(); }} />`}
    ${janela?.item && html`<${Confirmar} titulo="Tirar este item?" botao="Tirar da conta" pedirMotivo fechar=${fechar} texto=${`${janela.item.qtd}x ${janela.item.nome}, ${reais(janela.item.preco * janela.item.qtd)}`}
      fazer=${async (motivo) => { await api(`/vendas/${v.id}/itens/${janela.item.id}/cancelar`, { motivo }); recado('Item cancelado.'); recarregar(); }} />`}
  </div>`;
}

function Desconto({ v, fechar, recarregar }) {
  const [texto, mudar] = useState(v.desconto ? paraCampo(v.desconto) : ''); const [erro, mudarErro] = useState('');
  const valor = centavos(texto), cheio = v.total + v.desconto;
  const salvar = (desconto) => comErro(mudarErro, async () => {
    const r = await api(`/vendas/${v.id}/desconto`, { valor: desconto });
    recado(r.status === 'paga' ? 'Desconto feito. A conta foi encerrada.' : desconto ? 'Desconto feito.' : 'Desconto retirado.'); fechar(); recarregar();
  });
  return html`<${Janela} titulo="Dar desconto" fechar=${fechar}>
    <${CampoDinheiro} nome="Desconto em reais" ajuda="Exemplo: 5,00" valor=${texto} mudar=${mudar} />
    ${valor > 0 && valor <= cheio && html`<div class="linha entre quebra forte"><span>A conta fica em</span><span class="total valor">${reais(cheio - valor)}</span></div>`}
    <${Erro} texto=${erro} />
    <${Acao} classe="grande largo" disabled=${!valor} fazer=${salvar(valor)}>Dar o desconto<//>
    ${v.desconto > 0 && html`<${Acao} classe="claro largo" fazer=${salvar(0)}>Tirar o desconto<//>`}<//>`;
}

function TrocarMesa({ v, fechar, aoTrocar }) {
  const { config } = useApp(); const palavra = config.palavra_mesa;
  const { dados: mesas, erro: erroMesas } = useDados('/mesas');
  const [para, escolher] = useState(null); const [erro, mudarErro] = useState('');
  const destino = mesas?.find((m) => m.mesa === para);
  return html`<${Janela} titulo=${`${palavra} ${v.mesa}: trocar`} fechar=${fechar}>
    ${!mesas ? html`<${Espera} erro=${erroMesas} />` : html`<p>Para qual ${palavra.toLowerCase()} vai a conta?</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(5.2rem,1fr));gap:.6rem">${mesas.filter((m) => m.mesa !== v.mesa).map((m) => html`<button type="button" class="escolha" key=${m.mesa} aria-pressed=${m.mesa === para} aria-label=${`${palavra} ${m.mesa}, ${m.venda_id ? 'ocupada' : 'livre'}`} onClick=${() => escolher(m.mesa)}>
        <div style="font-size:1.3rem">${m.mesa}</div><div style="font-size:.85rem;font-weight:400">${m.venda_id ? 'Ocupada' : 'Livre'}</div></button>`)}</div>
      ${destino?.venda_id && html`<p class="aviso">A ${palavra} ${para} já tem conta. As duas contas vão virar uma só. Não dá para separar depois.</p>`}
      <${Erro} texto=${erro} />
      <${Acao} classe="grande largo" disabled=${!destino} fazer=${comErro(mudarErro, async () => { const nova = await api(`/mesas/${v.mesa}/trocar`, { para }); recado(`A conta está na ${palavra} ${para}.`); fechar(); await aoTrocar(nova); })}>${!destino ? 'Escolha acima' : destino.venda_id ? 'Juntar as contas' : `Levar para a ${palavra} ${para}`}<//>`}<//>`;
}
