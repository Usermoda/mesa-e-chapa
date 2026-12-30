// =====================================================================
// CAIXA: a tela principal. Tem duas partes:
//   Vender           escolhe os produtos, confere e recebe, ou manda para a cozinha e recebe depois (venda de balcão)
//   Contas abertas   mesas e vendas que ainda não foram pagas
// À esquerda a pessoa escolhe; à direita fica a conta, com os botões sempre à vista.
// No celular aparece uma parte de cada vez.
// =====================================================================
import { html, useState, useGuardado, api, useDados, useApp, pode, reais, centavos, paraCampo, hora, recado, Acao, Campo, CampoDinheiro, SimNao, Confirmar, Janela, Espera } from '/base.js';
import { Icone } from '/icones.js';
import { useCarrinho, EscolherItens, ConferirItens } from '/paginas/cardapio.js';
import { Receber, AbrirCaixa, nomeConta, comErro, Erro } from '/paginas/receber.js';
import { useCupom, useEnvio, Beneficio, ClienteDaConta } from '/paginas/cliente-cupom.js';
import { TrocarOuJuntar } from '/paginas/trocar-mesa.js';
import { BotaoNota } from '/paginas/papel-na-tela.js';
import { BotaoImprimirAqui } from '/paginas/impressao-celular.js';

const ESTILO = `
.caixa { height: 100%; display: grid; grid-template-columns: minmax(0, 1fr) clamp(20rem, 31vw, 26rem); }
.caixa-lista { min-height: 0; } .caixa-lista .tela-meio { overflow: hidden; padding-bottom: 0; } .caixa-lista .tela-meio.rola { overflow-y: auto; padding-bottom: 1.2rem; }
.caixa-conta { background: #FFF; border-left: 1px solid var(--fio); min-height: 0; } .caixa-conta .tela-topo { border-bottom: 1px solid var(--fio); padding-bottom: .8rem; min-height: 4.2rem; flex-wrap: nowrap; }
.caixa-conta .tela-meio { padding-top: .6rem; } .caixa-conta .tela-pe { box-shadow: 0 -6px 18px rgba(16, 32, 24, .05); }
.caixa-total { display: flex; justify-content: space-between; align-items: baseline; gap: .8rem; margin-bottom: .6rem; } .caixa-total .valor { font-size: 2.1rem; line-height: 1; font-weight: 780; letter-spacing: -.03em; }
.caixa-acoes { display: grid; grid-template-columns: repeat(auto-fit, minmax(4.6rem, 1fr)); gap: .4rem; margin-bottom: .6rem; }
.caixa-acoes > .botao { flex-direction: column; gap: .15rem; font-size: .8rem; font-weight: 650; padding: .35rem .2rem; min-height: 3.1rem; }
.caixa-botoes { display: flex; flex-direction: column; gap: .5rem; }
.caixa-contas { display: grid; grid-template-columns: repeat(auto-fill, minmax(10.5rem, 1fr)); gap: .75rem; }
.caixa-cartao { font: inherit; color: inherit; text-align: left; cursor: pointer; background: #FFF; border: 1.5px solid var(--fio); border-left: 6px solid var(--amarelo); border-radius: 14px; box-shadow: var(--sombra); padding: .8rem .9rem; display: flex; flex-direction: column; gap: .15rem; overflow-wrap: anywhere; }
.caixa-cartao:hover { border-color: var(--campo); border-left-color: var(--amarelo); } .caixa-cartao.quer { border-left-color: var(--azul); background: var(--azul-claro); } .caixa-cartao[aria-pressed="true"] { box-shadow: 0 0 0 2.5px var(--cor); }
.caixa-so-pequena { display: none; } .caixa-linha { display: flex; gap: .7rem; justify-content: space-between; padding: .6rem 0; border-bottom: 1px solid var(--fio); }
.caixa-estado { display: inline-flex; align-items: center; gap: .45rem; color: var(--suave); font-weight: 600; } .caixa-estado::before { content: ''; width: .6rem; height: .6rem; border-radius: 50%; background: #2E9E63; }
@media (max-height: 620px) { .caixa-total { margin-bottom: .4rem; } .caixa-total .valor { font-size: 1.7rem; } .caixa-acoes > .botao { flex-direction: row; min-height: 2.5rem; } .caixa-acoes .icone { display: none; } .caixa .tela-topo { padding: .55rem 1rem .5rem; min-height: 0; } .caixa .tela-pe { padding: .55rem 1rem; } .caixa .tela-pe .grande { min-height: 2.9rem; } .caixa-botoes { flex-direction: row; } .caixa-botoes .botao { flex: 1 1 0; padding: .3rem .5rem; font-size: 1rem; line-height: 1.15; } }
@media (max-width: 760px) { .caixa { grid-template-columns: minmax(0, 1fr); } .caixa.escolher > .caixa-conta, .caixa.conta > .caixa-lista { display: none; } .caixa-conta { border-left: 0; } .caixa-so-pequena { display: flex; } .caixa-lista .abas { max-width: 100%; } .caixa-lista .abas button { padding: .3rem .45rem; flex: 1 1 auto; justify-content: center; } .caixa-estado, .caixa-conta .tela-topo .suave { display: none; } .letra-enorme .caixa-conta .tela-topo .botao:not(.redondo) .icone { display: none; } .letra-enorme .caixa-conta .tela-topo .botao:not(.redondo) { padding: .4rem .5rem; font-size: .9rem; } }`;

export function Caixa() {
  const { config, ir } = useApp();
  const { dados: contas, erro, recarregar } = useDados('/vendas/abertas'); // já vem com "quer a conta" primeiro
  const { dados: caixa, recarregar: lerCaixa } = useDados('/caixa');
  const { dados: cardapio, erro: erroCardapio } = useDados('/cardapio');
  const vende = config.usa_balcao === '1';
  const [aba, mudarAba] = useState('vender');
  const vendendo = vende && aba === 'vender';
  const [naConta, verConta] = useState(false);  // só no celular: mostra a conta em vez da lista
  const [escolhida, escolher] = useState(null); // número da conta aberta
  const [recebendo, receber] = useState(null);  // venda na janela de pagamento
  const [abrindo, abrir] = useState(false);
  const carrinho = useCarrinho('caixa/itens');
  const conta = contas?.find((v) => v.id === escolhida), querem = contas?.filter((v) => v.quer_conta).length || 0;
  const trocarAba = (a) => { mudarAba(a); verConta(false); };

  // Pagou: a tela volta limpa para a próxima venda. Saiu sem pagar: a venda fica em "Contas abertas".
  const pagou = () => { receber(null); escolher(null); verConta(false); recarregar(); };
  // No balcão, o pedido vai para a cozinha mesmo assim: senão ele ficaria esquecido, sem ninguém preparar.
  const saiuSemPagar = async () => {
    const v = recebendo; receber(null);
    if (v.tipo === 'balcao') {
      mudarAba('contas'); escolher(v.id); verConta(true);
      // 409 = a conta já foi paga ou cancelada em outro aparelho: não há o que mandar
      if (!v.na_cozinha) try { await api(`/vendas/${v.id}/cozinha`, {}); recado(`${nomeConta(v, config)} foi para a cozinha. Falta receber.`); } catch (e) { if (e.status !== 409) recado(`O pedido não foi para a cozinha. ${e.message}`, true); }
    }
    recarregar();
  };

  return html`<div class=${'caixa ' + (naConta ? 'conta' : 'escolher')}><style>${ESTILO}</style>
    <section class="tela caixa-lista">
      <div class="tela-topo">
        ${vende ? html`<div class="abas" role="group" aria-label="O que fazer">
          <button type="button" aria-pressed=${vendendo} data-tecla="Alt+V" onClick=${() => trocarAba('vender')}>Vender</button>
          <button type="button" aria-pressed=${!vendendo} data-tecla="Alt+A" onClick=${() => trocarAba('contas')}>Contas abertas${contas?.length > 0 && html`<span class="bolha" style=${querem ? 'background:var(--azul);color:#FFF' : ''}>${contas.length}</span>`}</button></div>` : html`<h1>Contas abertas</h1>`}
        ${caixa === null ? html`<button type="button" class="botao" data-tecla="Alt+B" onClick=${() => abrir(true)}><${Icone} nome="cadeado" t="1.15" />Abrir o caixa</button>`
          : caixa?.avisar ? html`<button type="button" class="botao claro" style="border-color:#EBCB85;background:var(--amarelo-claro)" onClick=${() => ir('fechar')}><${Icone} nome="alerta" t="1.15" />Muito dinheiro na gaveta</button>`
          : caixa && html`<span class="caixa-estado">Caixa aberto às ${hora(caixa.aberto_em)}</span>`}
        <${PapeisComErro} />
      </div>
      ${vendendo ? html`<div class="tela-meio">${cardapio ? html`<${EscolherItens} cardapio=${cardapio} carrinho=${carrinho} />` : html`<${Espera} erro=${erroCardapio} />`}</div>
          <div class="tela-pe caixa-so-pequena"><button type="button" class="botao grande largo" disabled=${!carrinho.quantidade} onClick=${() => verConta(true)}>${carrinho.quantidade ? html`Ver o pedido<span class="valor">${reais(carrinho.total)}</span>` : 'Toque nos produtos'}</button></div>`
        : html`<div class="tela-meio rola">${!contas ? html`<${Espera} erro=${erro} />`
          : !contas.length ? html`<div class="vazio"><${Icone} nome="conta" t="3" /><p>Nenhuma conta aberta. Quando uma mesa fizer um pedido, a conta aparece aqui.</p></div>`
          : html`<div class="caixa-contas">${contas.map((v) => html`<button key=${v.id} type="button" class=${'caixa-cartao' + (v.quer_conta ? ' quer' : '')} aria-pressed=${v.id === escolhida} onClick=${() => { escolher(v.id); verConta(true); }}>
              <span class="forte" style="font-size:1.15rem">${nomeConta(v, config)}</span><span class="total valor">${reais(v.falta)}</span>
              <span class=${v.quer_conta ? 'forte' : 'suave'} style=${v.quer_conta ? 'color:var(--azul)' : ''}>${v.quer_conta ? 'Quer a conta' : v.tipo === 'balcao' ? (v.na_cozinha ? 'Na cozinha, falta pagar' : 'Falta pagar') : v.pago > 0 ? 'Pagou uma parte' : `Desde ${hora(v.aberta_em)}`}</span></button>`)}</div>`}</div>`}
    </section>
    <section class="tela caixa-conta" aria-label="Conta">
      ${vendendo ? html`<${VendaNova} cardapio=${cardapio} carrinho=${carrinho} voltar=${() => verConta(false)} receber=${receber} recarregar=${recarregar} />`
        : conta ? html`<${Conta} key=${conta.id} v=${conta} voltar=${() => verConta(false)} escolher=${escolher} recarregar=${recarregar} receber=${() => receber(conta)} />`
        : html`<div class="vazio" style="height:100%"><${Icone} nome="conta" t="3" /><p>Toque em uma conta para ver os itens e receber.</p></div>`}
    </section>
    ${recebendo && html`<${Receber} key=${recebendo.id} venda=${recebendo} fechar=${saiuSemPagar} pronto=${() => { if (vendendo) carrinho.limpar(); pagou(); }} />`}
    ${abrindo && html`<${Janela} titulo="Abrir o caixa" fechar=${() => abrir(false)}><${AbrirCaixa} aoAbrir=${async () => { await lerCaixa(); abrir(false); }} /><//>`}
  </div>`;
}

// ---------- O pedido que está sendo montado ----------
// "Enviar para a cozinha" imprime a comanda e deixa a conta em "Contas abertas", para receber depois.
// "Receber" cobra já, e a comanda sai no pagamento ou, se a pessoa fechar a janela sem receber, nessa hora.
function VendaNova({ cardapio, carrinho, voltar, receber, recarregar }) {
  const [texto, mudarTexto] = useGuardado('caixa/recado', ''); // recado para a cozinha
  const { config } = useApp(), fidelidade = config.fidelidade === '1'; // só aparece se existe campanha ou cupom ligado
  const [cliente, mudarCliente] = useGuardado('caixa/cliente', null), [codigo, mudarCodigo] = useGuardado('caixa/cupom', null);
  const cupom = useCupom({ ligado: fidelidade, clienteId: cliente?.id, tipo: 'balcao', carrinho, codigo });
  const enviar = useEnvio();
  const vazio = !carrinho.quantidade;
  const limpar = () => { carrinho.limpar(); mudarTexto(''); mudarCliente(null); mudarCodigo(null); voltar(); };
  const escolherCliente = async (id) => { mudarCliente(id && await api('/clientes/' + id)); mudarCodigo(null); };
  const gravar = (cozinha) => enviar({ tipo: 'balcao', recado: texto.trim(), itens: carrinho.paraEnviar(), ...(fidelidade && cliente && { cliente_id: cliente.id }) }, cupom, cozinha && { cozinha });
  // A venda já está gravada: daqui em diante ela é uma conta como as outras
  const cobrar = async () => { const v = await gravar(false); limpar(); receber(v); };
  const mandar = async () => { const v = await gravar(true); limpar(); recado(`${nomeConta(v, config)} foi para a cozinha. Para receber, abra Contas abertas.`); recarregar(); };
  return html`<div class="tela-topo"><button type="button" class="botao claro redondo caixa-so-pequena" aria-label="Voltar aos produtos" onClick=${voltar}><${Icone} nome="voltar" /></button><h2 class="cresce">Pedido novo</h2>
      ${!vazio && html`<button type="button" class="botao claro" data-tecla="Alt+L" onClick=${limpar}><${Icone} nome="lixo" t="1.1" />Limpar</button>`}</div>
    <div class="tela-meio">${vazio || !cardapio ? html`<div class="vazio"><${Icone} nome="sacola" t="3" /><p>Toque nos produtos para montar o pedido.</p></div>`
      : html`<${ConferirItens} cardapio=${cardapio} carrinho=${carrinho} /><div style="padding-top:.6rem"><${Campo} nome="Recado para a cozinha" placeholder="Só se precisar" maxlength="200" autocomplete="off" valor=${texto} mudar=${mudarTexto} /></div>
        ${fidelidade && html`<div class="coluna" style="gap:.6rem;padding-top:.8rem"><${ClienteDaConta} cliente=${cliente} escolher=${escolherCliente} />
          <${Beneficio} ...${cupom} usar=${async (c) => { if (c) await cupom.testar(c); mudarCodigo(c); }} /></div>`}`}</div>
    <div class="tela-pe">${cupom.desconto > 0 && html`<div class="linha entre forte" style="color:var(--cor-escura);margin-bottom:.4rem"><span>${cupom.cupom.nome}</span><span class="valor">${reais(-cupom.desconto)}</span></div>`}
      <div class="caixa-total"><span class="forte">Total</span><span class="valor">${reais(carrinho.total - cupom.desconto)}</span></div>
      <div class="caixa-botoes"><${Acao} classe="claro grande largo" data-tecla="Alt+E" disabled=${vazio} fazer=${mandar}>Enviar para a cozinha<//>
        <${Acao} classe="grande largo" disabled=${vazio} fazer=${cobrar}>Receber<//></div></div>`;
}

// ---------- Papéis que não saíram na impressora ----------
// Um botão vermelho no topo avisa; a janela mostra o que fazer com cada papel.
function PapeisComErro() {
  const { dados, recarregar } = useDados('/impressoes');
  const [aberta, abrir] = useState(false);
  const lista = (dados?.lista || []).filter((i) => i.status === 'erro');
  if (!lista.length) return null;
  const fazer = (i, acao) => async () => { await api(`/impressoes/${i.id}/${acao}`, {}); await recarregar(); if (lista.length === 1) abrir(false); };
  return html`<button type="button" class="botao" style="background:var(--vermelho);border-color:var(--vermelho);color:#FFF" onClick=${() => abrir(true)}><${Icone} nome="impressora" t="1.15" />Não saiu na impressora (${lista.length})</button>
    ${aberta && html`<${Janela} titulo="Não saiu na impressora" fechar=${() => abrir(false)}>${lista.map((i) => html`<div class="coluna" style="border-bottom:1px solid var(--fio);padding-bottom:.8rem" key=${i.id}><div><div class="forte">${i.titulo}</div><div class="suave">${i.erro}</div></div>
      <div class="linha quebra"><${Acao} fazer=${fazer(i, 'de-novo')}>Imprimir de novo<//><${Acao} classe="claro" fazer=${fazer(i, 'visto')}>Já vi<//></div></div>`)}<//>`}`;
}

// ---------- Uma conta aberta: itens, contas e o que fazer ----------
function Conta({ v, voltar, escolher, recarregar, receber }) {
  const { eu, config } = useApp();
  const [janela, abrir] = useState(null); // 'desconto' | 'mesa' | 'cancelar' | { item }
  const nome = nomeConta(v, config), fechar = () => abrir(null);
  const linha = (texto, valor) => html`<div class="linha entre" style="padding:.15rem 0"><span>${texto}</span><span class="valor">${reais(valor)}</span></div>`;
  const fidelidade = config.fidelidade === '1' || !!v.cupom, { dados: doCliente } = useDados(fidelidade && v.cliente?.id ? '/fidelidade/cliente/' + v.cliente.id : null);
  const mudarCliente = async (corpo) => { await api(`/vendas/${v.id}/cliente`, corpo); await recarregar(); };
  const mandar = async () => { await api(`/vendas/${v.id}/cozinha`, {}); recado(`${nome} foi para a cozinha.`); await recarregar(); };
  const mudarServico = async (cobrar) => { try { await api(`/vendas/${v.id}/servico`, { cobrar }); await recarregar(); } catch (e) { recado(e.message, true); } };

  return html`<div class="tela-topo"><button type="button" class="botao claro redondo caixa-so-pequena" aria-label="Voltar para as contas" onClick=${voltar}><${Icone} nome="voltar" /></button>
      <div class="cresce"><h2>${nome}</h2><span class="suave" style="font-size:.92rem">Aberta às ${hora(v.aberta_em)}</span></div>
      ${pode(eu, 'gestor') && html`<button type="button" class="botao perigo" onClick=${() => abrir('cancelar')}>Cancelar venda</button>`}</div>
    <div class="tela-meio">
      ${v.tipo === 'balcao' && html`<p class="aviso" style="margin-bottom:.4rem">${v.na_cozinha ? 'Este pedido já foi para a cozinha.' : 'Este pedido ainda não foi para a cozinha. Ele vai quando você enviar ou receber.'}</p>`}
      ${v.itens.map((i) => html`<div class="caixa-linha" key=${i.id}>
        <div class="cresce" style="overflow-wrap:anywhere"><div class="forte" style=${i.cancelado_em ? 'text-decoration:line-through;font-weight:450' : ''}>${i.qtd}x ${i.nome}</div>
          ${i.detalhes && html`<div style="color:var(--laranja);font-weight:600;font-size:.95rem">${i.detalhes}</div>`}${i.cancelado_em && html`<div class="suave">Cancelado: ${i.motivo}</div>`}</div>
        ${!i.cancelado_em && html`<span class="valor">${reais(i.preco * i.qtd)}</span><button type="button" class="botao perigo redondo" style="width:2.4rem;min-height:2.4rem" aria-label=${`Tirar ${i.nome}`} onClick=${() => abrir({ item: i })}><${Icone} nome="lixo" t="1.1" /></button>`}</div>`)}
      <div style="padding-top:.6rem">
        ${v.tipo === 'mesa' && Number(config.servico_pct) > 0 && html`<${SimNao} nome=${`Cobrar serviço de ${config.servico_pct}%?`} ajuda="O cliente pode escolher não pagar." valor=${v.servico_pct > 0} mudar=${mudarServico} />`}
        ${(v.servico > 0 || v.desconto > 0 || v.cupom) && linha('Itens', v.subtotal)}
        ${v.servico > 0 && linha(`Serviço (${v.servico_pct}%)`, v.servico)}
        ${v.cupom?.desconto > 0 && linha(v.cupom.nome, -v.cupom.desconto)}
        ${v.desconto > 0 && linha('Desconto', -v.desconto)}
        ${v.pago > 0 && html`${linha('Total da conta', v.total)}${linha('Já pagou', -v.pago)}`}
      </div>
      ${fidelidade && html`<div class="coluna" style="gap:.6rem;padding:.8rem 0"><${ClienteDaConta} cliente=${v.cliente} escolher=${(id) => mudarCliente({ cliente_id: id })} />
        <${Beneficio} cliente=${doCliente} cupom=${v.cupom} usar=${(cupom) => mudarCliente({ cupom })} /></div>`}
      <${BotaoImprimirAqui} vendaId=${v.id} />
    </div>
    <div class="tela-pe"><div class="caixa-total"><span class="forte">${v.pago > 0 ? 'Falta pagar' : 'Total'}</span><span class="valor">${reais(v.falta)}</span></div>
      <div class="caixa-acoes">
        <${BotaoNota} vendaId=${v.id} nome="Imprimir" tecla="Alt+I" />
        <button type="button" class="botao claro" data-tecla="Alt+D" onClick=${() => abrir('desconto')}><${Icone} nome="desconto" t="1.15" />Desconto</button>
        ${v.tipo === 'mesa' && html`<button type="button" class="botao claro" data-tecla="Alt+J" onClick=${() => abrir('mesa')}><${Icone} nome="trocar" t="1.15" />Trocar ou juntar</button>`}</div>
      <div class="caixa-botoes">${v.tipo === 'balcao' && !v.na_cozinha && v.itens.some((i) => !i.cancelado_em) && html`<${Acao} classe="claro grande largo" data-tecla="Alt+E" fazer=${mandar}>Enviar para a cozinha<//>`}
        <button type="button" class="botao grande largo" onClick=${receber}>Receber</button></div></div>

    ${janela === 'desconto' && html`<${Desconto} v=${v} fechar=${fechar} recarregar=${recarregar} />`}
    ${janela === 'mesa' && html`<${TrocarOuJuntar} mesa=${v.mesa} juntas=${v.juntas} fechar=${fechar} aoMudar=${async (nova) => { await recarregar(); escolher(nova.id); }} />`}
    ${janela === 'cancelar' && html`<${Confirmar} titulo=${`Cancelar ${nome}?`} botao="Cancelar a venda" pedirMotivo fechar=${fechar}
      texto=${v.pagamentos.length ? `Todos os itens serão cancelados. Devolva ao cliente ${reais(v.pagamentos.reduce((s, p) => s + p.valor, 0))} que ele já pagou.` : 'Todos os itens serão cancelados. Não dá para desfazer.'}
      fazer=${async (motivo) => { await api(`/vendas/${v.id}/cancelar`, { motivo }); recado('Venda cancelada.'); voltar(); recarregar(); }} />`}
    ${janela?.item && html`<${Confirmar} titulo="Tirar este item?" botao="Tirar da conta" pedirMotivo fechar=${fechar} texto=${`${janela.item.qtd}x ${janela.item.nome}, ${reais(janela.item.preco * janela.item.qtd)}`}
      fazer=${async (motivo) => { await api(`/vendas/${v.id}/itens/${janela.item.id}/cancelar`, { motivo }); recado('Item cancelado.'); recarregar(); }} />`}
  `;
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
