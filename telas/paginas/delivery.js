// =====================================================================
// DELIVERY: 1. quem pede   2. o que vai pedir   3. confere e envia
// =====================================================================
import { html, useState, useEffect, useRef, api, novaChave, useDados, useApp, reais, centavos, telefone, recado, Acao, Campo, CampoDinheiro, Espera } from '/base.js';
import { useCarrinho, EscolherItens, ConferirItens } from '/paginas/cardapio.js';
import { FormEndereco, enderecoEmLinha, soTelefone } from '/paginas/clientes.js';

const ESTILO = `
.delivery-colunas { display: flex; flex-wrap: wrap; gap: 1rem; align-items: flex-start; }
.delivery-colunas > section { flex: 1 1 18rem; min-width: 0; }
.delivery-colunas > .delivery-itens { flex-grow: 2; }
.delivery-opcoes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 7.5rem), 1fr)); gap: .5rem; }
.delivery-endereco { text-align: left; line-height: 1.3; padding: .7rem 1rem; overflow-wrap: anywhere; } .delivery-endereco span { font-weight: 400; }
.delivery-achou { background: #D5EEE1; border-radius: var(--raio); padding: .8rem 1rem; overflow-wrap: anywhere; }
.delivery-confere .cartao { padding: 0 0 .8rem; border-radius: 0; border-bottom: 1px solid #D5DBD8; }
.delivery-taxa { background: #E3ECF8; border-radius: var(--raio); padding: .8rem 1rem; }
@media (max-width: 700px) { .delivery-colunas > section { flex-basis: 100%; } }`;

export function Delivery() {
  const { ir } = useApp();
  const { dados: cardapio, erro } = useDados('/cardapio');
  const [enviado, mudarEnviado] = useState(null); // a venda que acabou de ser enviada
  if (!cardapio) return html`<${Espera} erro=${erro} />`;
  if (enviado) return html`<div class="cartao coluna centro" style="max-width:30rem;margin:0 auto;gap:1.2rem" role="status">
    <h1 style="font-size:1.9rem">Pedido enviado!</h1><p style="font-size:1.15rem">Pedido ${enviado.id}. A cozinha já recebeu.</p><p class="total">${reais(enviado.total)}</p>
    <button type="button" class="botao grande largo" onClick=${() => mudarEnviado(null)}>Fazer outro pedido</button>
    <button type="button" class="botao claro grande largo" onClick=${() => ir('entregas')}>Ver as entregas</button></div>`;
  return html`<${Pedido} cardapio=${cardapio} pronto=${mudarEnviado} />`;
}

function Pedido({ cardapio, pronto }) {
  const carrinho = useCarrinho();
  const [tipo, mudarTipo] = useState('entrega');
  const [fone, mudarFone] = useState('');
  const [procurar, mudarProcurar] = useState(''); // telefone completo, pronto para procurar
  const [endId, mudarEndId] = useState(null);     // endereço escolhido, ou 'novo'
  const [formaId, mudarForma] = useState(null);
  const [troco, mudarTroco] = useState('');
  const [recadoCozinha, mudarRecado] = useState('');
  const envio = useRef({ conteudo: '', chave: '' });

  // ---------- 1. Procura o cliente quando o telefone está completo ----------
  // Celular tem 11 números (o terceiro é 9) e telefone fixo tem 10
  const num = soTelefone(fone), completo = num.length === 11 || (num.length === 10 && num[2] !== '9');
  useEffect(() => { mudarEndId(null); if (!completo) { mudarProcurar(''); return; } const t = setTimeout(() => mudarProcurar(num), 300); return () => clearTimeout(t); }, [num]);
  const { dados: achado, erro: erroCliente, recarregar } = useDados(completo && procurar === num ? '/clientes?telefone=1&q=' + num : null);
  const cliente = achado || null, novo = achado === null;

  // Se só existe um endereço, ele já vem escolhido
  const enderecos = cliente?.enderecos || [];
  const endereco = tipo === 'entrega' ? enderecos.find((e) => e.id === endId) || (endId === null && enderecos.length === 1 ? enderecos[0] : null) : null;
  const pedirEndereco = cliente && tipo === 'entrega' && (endId === 'novo' || !enderecos.length);

  const salvarEndereco = async (e) => { const c = await api(`/clientes/${cliente.id}/enderecos`, e); await recarregar(); mudarEndId(c.endereco_id); };

  // ---------- 3. Contas e envio ----------
  const taxa = endereco?.taxa ?? 0, total = carrinho.total + taxa;
  const forma = cardapio.formas.find((f) => f.id === formaId);
  const trocoPara = forma?.tipo === 'dinheiro' && troco.trim() ? centavos(troco) : 0;
  const erroTroco = trocoPara === null ? 'Digite o valor assim: 100,00' : trocoPara && trocoPara < total ? `Precisa ser ${reais(total)} ou mais.` : '';
  const falta = !cliente ? 'Falta o cliente' : tipo === 'entrega' && !endereco ? 'Falta o endereço' : !carrinho.quantidade ? 'Escolha os itens' : !forma ? 'Escolha o pagamento' : erroTroco ? 'Confira o troco' : '';

  const enviar = async () => {
    const pedido = { tipo, cliente_id: cliente.id, ...(endereco ? { endereco_id: endereco.id } : {}), forma_id: forma.id, troco_para: trocoPara, recado: recadoCozinha, itens: carrinho.paraEnviar() };
    // Mesmo pedido, mesma chave: se a rede falhar e a pessoa tentar de novo, não sai repetido
    const conteudo = JSON.stringify(pedido);
    if (envio.current.conteudo !== conteudo) envio.current = { conteudo, chave: novaChave() };
    const venda = await api('/vendas', { chave: envio.current.chave, ...pedido });
    recado('Pedido enviado.'); // toma o lugar de um aviso de erro que ainda esteja na tela
    pronto(venda);
  };

  return html`<div class="delivery-colunas"><style>${ESTILO}</style>
    <section class="cartao coluna"><h1>1. Quem está pedindo?</h1>
      <${Campo} nome="Telefone com DDD" type="tel" valor=${fone} mudar=${mudarFone} placeholder="51 90000-0000" autocomplete="off" />
      <div class="delivery-opcoes" role="group" aria-label="Entrega ou retirada">${[['entrega', 'Entregar'], ['retirada', 'Vem buscar']].map(([v, t]) => html`<button type="button" class="escolha" aria-pressed=${tipo === v} onClick=${() => mudarTipo(v)}>${t}</button>`)}</div>
      ${erroCliente && html`<p class="aviso erro" role="alert">${erroCliente}</p><${Acao} classe="claro" fazer=${recarregar}>Procurar de novo<//>`}
      ${completo && achado === undefined && !erroCliente && html`<p class="suave" role="status">Procurando...</p>`}
      ${cliente && html`<div class="delivery-achou" role="status"><div class="forte" style="font-size:1.2rem">${cliente.nome}</div>${telefone(cliente.telefone)}</div>`}
      ${cliente && tipo === 'entrega' && enderecos.length > 0 && html`<h2>Entregar onde?</h2>
        ${enderecos.map((e) => html`<button key=${e.id} type="button" class="escolha delivery-endereco" aria-pressed=${endereco?.id === e.id} onClick=${() => mudarEndId(e.id)}>${e.apelido}<br /><span>${enderecoEmLinha(e)}</span></button>`)}
        <button type="button" class="escolha delivery-endereco" aria-pressed=${endId === 'novo'} onClick=${() => mudarEndId('novo')}>Outro endereço</button>`}
      ${pedirEndereco && html`<${FormEndereco} key=${'endereco' + cliente.id} salvar=${salvarEndereco} />`}
      ${novo && html`<${ClienteNovo} key=${num} numero=${num} tipo=${tipo} salvo=${recarregar} />`}
    </section>
    <section class="coluna delivery-itens"><h2 style="font-size:1.6rem">2. O que vai pedir?</h2><${EscolherItens} cardapio=${cardapio} carrinho=${carrinho} /></section>
    <section class="cartao coluna"><h2 style="font-size:1.6rem">3. Confira e envie</h2>
      ${carrinho.quantidade ? html`<div class="delivery-confere"><${ConferirItens} cardapio=${cardapio} carrinho=${carrinho} /></div>` : html`<p class="suave">Nenhum item ainda.</p>`}
      <${Campo} nome="Recado para a cozinha" valor=${recadoCozinha} mudar=${mudarRecado} maxlength="200" placeholder="Se precisar" autocomplete="off" />
      <div class="delivery-taxa linha entre"><span><b>${tipo === 'entrega' ? 'Taxa de entrega' : 'Vem buscar'}</b><br />${tipo === 'entrega' ? endereco?.bairro || 'Falta o endereço' : 'Sem taxa'}</span><b class="valor" style="font-size:1.2rem">${tipo === 'entrega' && !endereco ? '--' : reais(taxa)}</b></div>
      <h3>Como vai pagar?</h3>
      <div class="delivery-opcoes" role="group" aria-label="Como vai pagar">${cardapio.formas.map((f) => html`<button key=${f.id} type="button" class="escolha" aria-pressed=${f.id === formaId} onClick=${() => mudarForma(f.id)}>${f.nome}</button>`)}</div>
      ${forma?.tipo === 'dinheiro' && html`<${CampoDinheiro} nome="Troco para quanto?" ajuda="Deixe vazio se não precisa de troco" valor=${troco} mudar=${mudarTroco} aria-invalid=${!!erroTroco} />${erroTroco && html`<p class="aviso erro" role="alert">${erroTroco}</p>`}`}
      <div class="linha entre quebra" style="gap:0 .8rem;border-top:2px solid #C9D2CD;padding-top:.8rem"><span class="forte" style="font-size:1.2rem">Total</span><span class="total valor" style="font-size:2rem">${reais(total)}</span></div>
      <${Acao} classe="grande largo" disabled=${!!falta} fazer=${enviar}>${falta || 'Enviar para a cozinha'}<//>
    </section></div>`;
}

// Telefone que ainda não tem cadastro: nome e, se for entrega, o endereço
function ClienteNovo({ numero, tipo, salvo }) {
  const [nome, mudarNome] = useState('');
  const salvar = async (endereco) => { await api('/clientes', { nome, telefone: numero, ...(endereco ? { endereco } : {}) }); await salvo(); };
  const campoNome = html`<${Campo} nome="Nome do cliente" valor=${nome} mudar=${mudarNome} maxlength="80" autocomplete="off" />`;
  return html`<p class="aviso" role="status">Cliente novo. Preencha uma vez e fica salvo.</p>
    ${tipo === 'entrega' ? html`<${FormEndereco} antes=${campoNome} impede=${nome.trim() ? '' : 'Falta o nome'} botao="Salvar cliente" salvar=${salvar} />`
      : html`${campoNome}<${Acao} classe="grande largo" disabled=${!nome.trim()} fazer=${() => salvar()}>${nome.trim() ? 'Salvar cliente' : 'Falta o nome'}<//>`}`;
}
