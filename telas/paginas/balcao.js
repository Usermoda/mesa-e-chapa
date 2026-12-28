// =====================================================================
// BALCÃO: escolher, conferir e receber
// A cozinha só recebe o pedido depois do pagamento.
// Na tela grande, escolher e conferir ficam lado a lado.
// =====================================================================
import { html, useState, useRef, api, useDados, useApp, pode, novaChave, reais, recado, Acao, Campo, Confirmar, Espera } from '/base.js';
import { useCarrinho, EscolherItens, ConferirItens } from '/paginas/cardapio.js';
import { Receber, nomeConta } from '/paginas/receber.js';

export function Balcao() {
  const { eu, config, ir } = useApp();
  const { dados: cardapio, erro } = useDados('/cardapio');
  const carrinho = useCarrinho();
  const [passo, irPara] = useState('escolher'); // só importa na tela pequena
  const [texto, mudarTexto] = useState('');     // recado para a cozinha
  const [venda, mudarVenda] = useState(null);   // venda gravada, esperando o pagamento
  const [recebendo, receber] = useState(false);
  const [cancelando, cancelar] = useState(false);
  const envio = useRef({ conteudo: '', chave: '' });

  const recomecar = () => { carrinho.limpar(); mudarTexto(''); mudarVenda(null); receber(false); irPara('escolher'); window.scrollTo(0, 0); };
  async function gravar() {
    const pedido = { tipo: 'balcao', recado: texto.trim(), itens: carrinho.paraEnviar() };
    // Mesmo pedido = mesma chave: se a conexão cair e a pessoa tentar de novo, não grava duas vendas
    const conteudo = JSON.stringify(pedido);
    if (envio.current.conteudo !== conteudo) envio.current = { conteudo, chave: novaChave() };
    const v = await api('/vendas', { ...pedido, chave: envio.current.chave });
    envio.current = { conteudo: '', chave: '' };
    mudarVenda(v); receber(true);
  }

  if (!cardapio) return html`<${Espera} erro=${erro} />`;

  // A venda já existe, mas a pessoa saiu do pagamento
  if (venda) return html`<div class="cartao coluna" style="max-width:34rem;margin:0 auto">
    <h1>${nomeConta(venda, config)} ainda não foi pago</h1>
    <div class="linha entre quebra forte"><span>Falta pagar</span><span class="total valor">${reais(venda.falta)}</span></div>
    <p class="aviso">A venda ficou em aberto no Caixa. A cozinha só recebe o pedido depois do pagamento.</p>
    <button type="button" class="botao grande largo" onClick=${() => receber(true)}>Receber agora</button>
    <button type="button" class="botao claro largo" onClick=${recomecar}>Deixar no Caixa e fazer outra venda</button>
    ${pode(eu, 'gestor') ? html`<button type="button" class="botao perigo largo" onClick=${() => cancelar(true)}>Cancelar venda</button>` : html`<p class="suave">Para cancelar esta venda, chame o gestor.</p>`}
    ${recebendo && html`<${Receber} venda=${venda} pronto=${recomecar} fechar=${async () => { receber(false); try { mudarVenda(await api(`/vendas/${venda.id}`)); } catch (e) { recado(e.message, true); } }} />`}
    ${cancelando && html`<${Confirmar} titulo="Cancelar esta venda?" botao="Cancelar a venda" pedirMotivo fechar=${() => cancelar(false)} texto=${venda.pago > 0 ? `Devolva ao cliente ${reais(venda.pago)} que ele já pagou.` : 'Nada foi enviado para a cozinha.'}
      fazer=${async (motivo) => { await api(`/vendas/${venda.id}/cancelar`, { motivo }); recado('Venda cancelada.'); recomecar(); }} />`}
  </div>`;

  const { quantidade, total } = carrinho, vazio = !quantidade;
  return html`<div class=${`balcao-telas ${passo}`}>
    <style>
      .balcao-telas { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 25rem); gap: 1.2rem; align-items: start; }
      .balcao-conferir { position: sticky; top: 1rem; } .balcao-pequena { display: none; }
      @media (min-width: 901px) { .balcao-itens { max-height: 48vh; overflow-y: auto; } }
      /* Tela pequena: um passo de cada vez, com o botão sempre embaixo */
      @media (max-width: 900px) {
        .balcao-telas { grid-template-columns: minmax(0, 1fr); } .balcao-conferir { position: static; } .balcao-pequena { display: flex; }
        .balcao-telas.escolher .balcao-conferir, .balcao-telas.conferir .balcao-escolher { display: none; }
        .balcao-barra { position: sticky; bottom: 0; z-index: 6; background: var(--fundo); padding: .7rem 0; }
      }
    </style>
    <section class="coluna balcao-escolher"><h1>O que o cliente vai levar?</h1>
      <${EscolherItens} cardapio=${cardapio} carrinho=${carrinho} />
      <div class="balcao-barra balcao-pequena"><button type="button" class="botao grande largo" disabled=${vazio} onClick=${() => { irPara('conferir'); window.scrollTo(0, 0); }}>${vazio ? 'Escolha os itens' : `Conferir ${reais(total)}`}</button></div>
    </section>
    <section class="coluna balcao-conferir">
      <div class="linha entre quebra"><h2>Conferir o pedido</h2><button type="button" class="botao claro balcao-pequena" onClick=${() => irPara('escolher')}>Voltar</button></div>
      ${vazio ? html`<p class="cartao suave">Coloque os itens com o botão +.</p>` : html`
        <div class="balcao-itens"><${ConferirItens} cardapio=${cardapio} carrinho=${carrinho} /></div>
        <${Campo} nome="Recado para a cozinha" ajuda="Só se precisar." maxlength="200" autocomplete="off" valor=${texto} mudar=${mudarTexto} />`}
      <div class="coluna balcao-barra">
        <div class="linha entre quebra forte"><span style="font-size:1.2rem">Total</span><span class="valor" style="font-size:2.2rem;line-height:1.1">${reais(total)}</span></div>
        <${Acao} classe="grande largo" disabled=${vazio} fazer=${gravar}>Receber<//>
      </div>
      ${!vazio && html`<button type="button" class="botao claro largo" onClick=${recomecar}>Começar de novo</button>`}
    </section>
  </div>`;
}
