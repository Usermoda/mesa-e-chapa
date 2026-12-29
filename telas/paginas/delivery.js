// =====================================================================
// DELIVERY: 1. quem pede   2. o que vai pedir   3. confere, escolhe o pagamento e envia
// Em tela larga: à esquerda a pessoa escolhe (cliente ou produtos); à direita fica o
// pedido inteiro, com o total e o botão sempre à vista. No celular é um passo de cada vez.
// =====================================================================
import { html, useState, useEffect, useLayoutEffect, useRef, useGuardado, esquecer, temTeclado, api, useDados, useApp, reais, centavos, telefone, recado, Acao, Campo, CampoDinheiro, Espera } from '/base.js';
import { Icone } from '/icones.js';
import { VerNota } from '/paginas/papel-na-tela.js';
import { useCarrinho, EscolherItens, ConferirItens } from '/paginas/cardapio.js';
import { useCupom, useEnvio, Beneficio } from '/paginas/cliente-cupom.js';
import { useBuscaClientes, CampoBusca, ListaClientes, JanelaCadastro, enderecoEmLinha, pareceTelefone, soTelefone } from '/paginas/clientes.js';

const ESTILO = `
.delivery { height: 100%; display: grid; grid-template-columns: minmax(0, 1fr) clamp(20rem, 33vw, 27rem); grid-template-rows: auto minmax(0, 1fr); }
.delivery-passos { grid-column: 1; } .delivery-escolher { grid-column: 1; min-height: 0; } .delivery-produtos { overflow: hidden; padding-bottom: 0; }
.delivery-pedido { grid-column: 2; grid-row: 1 / 3; background: #FFF; border-left: 1px solid var(--fio); min-height: 0; }
.delivery-pedido > .tela-topo { border-bottom: 1px solid var(--fio); min-height: 4.2rem; flex-wrap: nowrap; } .delivery-pedido > .tela-meio { padding-top: .8rem; } .delivery-pedido > .tela-pe { box-shadow: 0 -6px 18px rgba(16, 32, 24, .05); }
.delivery-bloco { padding-bottom: .9rem; margin-bottom: .9rem; border-bottom: 1px solid var(--fio); } .delivery-bloco:last-child { border-bottom: 0; margin-bottom: 0; }
.delivery-bloco.falta { outline: 3px solid var(--amarelo); outline-offset: 5px; border-radius: 6px; border-color: transparent; }
.delivery-opcoes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .5rem; } .delivery-opcoes .escolha { min-height: 48px; padding: .35rem .4rem; overflow-wrap: anywhere; display: flex; align-items: center; justify-content: center; gap: .45rem; line-height: 1.15; }
.delivery-quem { background: var(--fundo); border-radius: 14px; padding: .3rem .8rem; } .delivery-quem > div { display: flex; align-items: center; gap: .7rem; padding: .5rem 0; overflow-wrap: anywhere; line-height: 1.25; } .delivery-quem > div + div { border-top: 1px solid var(--linha); }
.delivery-quem .botao { min-height: 2.6rem; padding: .3rem .8rem; }
.delivery-endereco { text-align: left; line-height: 1.3; padding: .6rem .9rem; overflow-wrap: anywhere; } .delivery-endereco span { font-weight: 450; }
.delivery-taxa { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 1rem; color: var(--suave); font-size: .95rem; }
.delivery-total { display: flex; justify-content: space-between; align-items: baseline; gap: .8rem; margin: .1rem 0 .6rem; } .delivery-total .valor { font-size: 2.1rem; line-height: 1; font-weight: 780; letter-spacing: -.03em; }
@media (max-height: 620px) { .delivery-total { margin-bottom: .4rem; } .delivery-total .valor { font-size: 1.7rem; } .delivery .tela-topo { padding: .55rem 1rem .5rem; min-height: 0; } .delivery .tela-pe { padding: .55rem 1rem; } .delivery .tela-pe .grande { min-height: 48px; } }
@media (max-width: 760px) { .delivery { grid-template-columns: minmax(0, 1fr); } .delivery-pedido { grid-column: 1; grid-row: 2; border-left: 0; }
  .delivery-passos h1 { display: none; } .delivery-passos .abas { display: flex; width: 100%; } .delivery-passos .abas button { flex: 1 1 auto; justify-content: center; padding: .3rem .4rem; } }`;

// Diz se a tela é de celular (a mesma medida usada no estilo acima)
function useTelaPequena() {
  const [regra] = useState(() => matchMedia('(max-width: 760px)'));
  const [sim, mudar] = useState(regra.matches);
  useEffect(() => { const ver = () => mudar(regra.matches); regra.addEventListener('change', ver); return () => regra.removeEventListener('change', ver); }, []);
  return sim;
}

export function Delivery() {
  const { ir } = useApp();
  const { dados: cardapio, erro } = useDados('/cardapio');
  const [enviado, mudarEnviado] = useState(null); // a venda que acabou de ser enviada
  const [vez, mudarVez] = useState(0);            // muda o número para começar um pedido limpo
  if (!cardapio) return html`<${Espera} erro=${erro} />`;
  if (enviado) return html`<div class="tela"><div class="tela-meio" style="display:grid;padding-top:1.2rem"><div class="cartao coluna" style="width:min(30rem,100%);margin:auto;padding:1.6rem;gap:1rem;text-align:center;align-items:center" role="status">
    <span style="display:grid;place-items:center;width:4rem;height:4rem;border-radius:50%;background:var(--cor-clara);color:var(--cor-escura)"><${Icone} nome="certo" t="2.2" /></span>
    <h1>Pedido enviado!</h1><p>Pedido ${enviado.id}. A cozinha já recebeu.</p><p class="total">${reais(enviado.total)}</p>
    <button type="button" class="botao grande largo" onClick=${() => mudarEnviado(null)}>Fazer outro pedido</button>
    <button type="button" class="botao claro grande largo" onClick=${() => ir('entregas')}><${Icone} nome="moto" />Ver as entregas</button></div></div>
    ${enviado.nota && html`<${VerNota} vendaId=${enviado.id} fechar=${() => mudarEnviado({ ...enviado, nota: false })} />`}</div>`;
  return html`<${Pedido} key=${vez} cardapio=${cardapio} pronto=${mudarEnviado} limpar=${() => { esquecer('delivery/'); mudarVez(vez + 1); }} />`;
}

function Pedido({ cardapio, pronto, limpar }) {
  const { config } = useApp();
  const pequena = useTelaPequena();
  const carrinho = useCarrinho('delivery/itens'), busca = useBuscaClientes();
  const [passo, mudarPasso] = useGuardado('delivery/passo', 'cliente');  // 'cliente' | 'itens' | 'conferir' (este só no celular)
  const [trocando, trocar] = useState(false);       // tocou em "Trocar": mostra a lista de novo
  const [clienteId, mudarCliente] = useGuardado('delivery/clienteId', null);
  const [tipo, mudarTipo] = useGuardado('delivery/tipo', 'entrega');
  const [endId, mudarEndId] = useGuardado('delivery/endId', null);       // endereço escolhido
  const [outroEnd, verEnderecos] = useState(false); // mostra os endereços do cliente para trocar
  const [janela, abrir] = useState('');             // 'cliente' | 'endereco'
  const [formaId, mudarForma] = useGuardado('delivery/formaId', null);
  const [troco, mudarTroco] = useGuardado('delivery/troco', '');
  const [recadoCozinha, mudarRecado] = useGuardado('delivery/recadoCozinha', '');
  const [chamado, chamar] = useState('');           // parte que o botão principal mostrou que falta
  const [codigo, mudarCodigo] = useGuardado('delivery/cupom', null);     // null = o melhor prêmio entra sozinho
  const gravar = useEnvio();
  const [tocada, tocarForma] = useState(null);      // forma de pagamento que acabou de ser tocada
  const partes = useRef({});                        // lugar de cada parte na tela, para rolar até ela
  // Escolheu Dinheiro: o cursor vai para o troco assim que o campo aparece, antes de a pessoa digitar outra coisa
  useLayoutEffect(() => { if (!tocada) return; const lugar = partes.current.pagamento; lugar?.scrollIntoView({ block: 'nearest' }); if (tocada.dinheiro) lugar?.querySelector('input')?.focus(); }, [tocada]);

  // ---------- 1. Quem pede e onde entrega ----------
  const { dados: cliente, erro: erroCliente, recarregar } = useDados(clienteId ? '/clientes/' + clienteId : null);
  const enderecos = cliente?.enderecos || [];
  // Se só existe um endereço, ele já vem escolhido
  const endereco = tipo === 'entrega' ? enderecos.find((e) => e.id === endId) || (enderecos.length === 1 ? enderecos[0] : null) : null;
  const escolherCliente = (id, enderecoId = null) => {
    if (id !== clienteId) { mudarCliente(id); mudarEndId(enderecoId); mudarCodigo(null); }
    trocar(false); verEnderecos(false); abrir('');
    if (!pequena) mudarPasso('itens'); // no celular, primeiro mostra o cliente e o endereço
  };
  const salvarCliente = async (d) => { const c = await api('/clientes', d); escolherCliente(c.id); };
  const salvarEndereco = async (d) => { const c = await api(`/clientes/${clienteId}/enderecos`, d.endereco); await recarregar(); mudarEndId(c.endereco_id); verEnderecos(false); abrir(''); };
  const verLista = () => { mudarPasso('cliente'); trocar(true); };

  // ---------- 3. Contas e envio ----------
  const taxa = endereco?.taxa ?? 0, cupom = useCupom({ ligado: config.fidelidade === '1' && !!cliente, clienteId, tipo, taxa, carrinho, codigo });
  const total = carrinho.total + taxa - cupom.desconto;
  const forma = cardapio.formas.find((f) => f.id === formaId);
  const trocoPara = forma?.tipo === 'dinheiro' && troco.trim() ? centavos(troco) : 0;
  const erroTroco = trocoPara === null ? 'Digite o valor assim: 100,00' : trocoPara && trocoPara < total ? `Precisa ser ${reais(total)} ou mais.` : '';
  // A primeira coisa que falta. O botão principal diz o que é e leva até lá.
  const falta = !clienteId || erroCliente ? ['cliente', 'Escolher o cliente'] : !cliente ? ['espera', 'Aguarde...'] : tipo === 'entrega' && !endereco ? ['endereco', enderecos.length ? 'Escolher o endereço' : 'Colocar o endereço']
    : !carrinho.quantidade ? ['itens', 'Escolher os itens'] : !forma ? ['pagamento', 'Escolher o pagamento'] : erroTroco ? ['pagamento', 'Corrigir o troco'] : null;
  const irAoQueFalta = () => {
    const [parte] = falta; chamar(parte);
    if (parte === 'cliente') { verLista(); setTimeout(() => partes.current.tela?.querySelector('.procurar input')?.focus(), 50); }
    else if (parte === 'itens') { mudarPasso('itens'); setTimeout(() => temTeclado() && partes.current.tela?.querySelector('.procurar input')?.focus(), 50); }
    else if (parte === 'endereco' && !enderecos.length) abrir('endereco');
    else { const lugar = partes.current[parte === 'endereco' ? 'quem' : parte]; lugar?.scrollIntoView({ block: 'nearest' }); if (temTeclado()) lugar?.querySelector(parte === 'endereco' ? '.delivery-endereco' : erroTroco ? 'input' : '.escolha')?.focus(); }
  };

  const enviar = async () => {
    const pedido = { tipo, cliente_id: cliente.id, ...(endereco ? { endereco_id: endereco.id } : {}), forma_id: forma.id, troco_para: trocoPara, recado: recadoCozinha, itens: carrinho.paraEnviar(), ...(config.ver_nota === '1' && { ver_nota: true }) }; // ver_nota: mostra a nota na tela em vez de imprimir direto
    const venda = await gravar(pedido, cupom); // se a rede falhar e a pessoa tentar de novo, não sai repetido
    recado('Pedido enviado.'); // toma o lugar de um aviso de erro que ainda esteja na tela
    limpar(); pronto({ ...venda, nota: pedido.ver_nota });
  };

  // ---------- O que aparece agora ----------
  const naLista = passo === 'cliente' && (!pequena || !clienteId || trocando);
  const naEsquerda = !pequena || naLista || passo === 'itens', naDireita = !pequena || !naEsquerda;
  const soQuem = pequena && passo === 'cliente'; // primeiro passo do celular, com o cliente já escolhido
  const pendente = soQuem && falta?.[0] === 'pagamento' ? null : falta; // o pagamento só aparece no passo Conferir
  const abas = [['cliente', 'Cliente'], ['itens', 'Itens'], ...(pequena ? [['conferir', 'Conferir']] : [])];
  const abaAtual = !pequena && passo === 'conferir' ? 'itens' : passo;
  const botaoNovo = html`<button type="button" class=${'botao ' + (busca.ninguem ? '' : 'claro') + (pequena ? ' grande largo' : '')} data-tecla="Alt+N" onClick=${() => abrir('cliente')}><${Icone} nome="novo-cliente" t="1.15" />Cliente novo</button>`;
  // Quem procurou um telefone ou um nome sem cadastro não precisa digitar de novo
  const digitado = busca.texto.trim(), pessoa = !busca.ninguem ? { nome: '', telefone: '' } : pareceTelefone(digitado) ? { nome: '', telefone: telefone(soTelefone(digitado)) } : { nome: digitado, telefone: '' };

  const quem = html`<div class=${'coluna delivery-bloco' + (falta?.[0] === 'endereco' && chamado === 'endereco' ? ' falta' : '')} ref=${(x) => { partes.current.quem = x; }}>
    <div class="delivery-opcoes" role="group" aria-label="Entrega ou retirada">${[['entrega', 'Entregar', 'moto', 'Alt+E'], ['retirada', 'Vem buscar', 'sacola', 'Alt+B']].map(([v, t, i, tecla]) => html`<button key=${v} type="button" class="escolha" data-tecla=${tecla} aria-pressed=${tipo === v} onClick=${() => mudarTipo(v)}><${Icone} nome=${i} t="1.2" />${t}</button>`)}</div>
    <div class="delivery-quem">
      <div><${Icone} nome="pessoa" />${cliente ? html`<span class="cresce"><b>${cliente.nome}</b><br /><span class="valor">${telefone(cliente.telefone)}</span></span>` : html`<span class="cresce suave">${erroCliente || (clienteId ? 'Carregando...' : 'Nenhum cliente escolhido')}</span>`}
        ${clienteId && html`<button type="button" class="botao claro" aria-label="Trocar o cliente" data-tecla="Alt+C" onClick=${verLista}>Trocar</button>`}</div>
      ${endereco && html`<div><${Icone} nome="lugar" /><span class="cresce"><b>${endereco.apelido}</b><br />${enderecoEmLinha(endereco)}${endereco.referencia && html`<br /><span class="suave">${endereco.referencia}</span>`}</span>
        ${!outroEnd && html`<button type="button" class="botao claro" aria-label="Mudar o endereço" onClick=${() => verEnderecos(true)}>Mudar</button>`}</div>`}
    </div>
    ${cliente && tipo === 'entrega' && (!endereco || outroEnd) && html`<h3>${enderecos.length ? 'Entregar onde?' : 'Falta o endereço da entrega'}</h3>
      ${enderecos.map((e) => html`<button key=${e.id} type="button" class="escolha delivery-endereco" aria-pressed=${endereco?.id === e.id} onClick=${() => { mudarEndId(e.id); verEnderecos(false); }}>${e.apelido}<br /><span>${enderecoEmLinha(e)}</span></button>`)}
      <button type="button" class="botao claro" onClick=${() => abrir('endereco')}><${Icone} nome="mais" t="1.15" />Endereço novo</button>`}
  </div>`;

  return html`<div class="delivery" ref=${(x) => { partes.current.tela = x; }}><style>${ESTILO}</style>
    <div class="tela-topo delivery-passos"><h1>Delivery</h1><div class="abas" role="group" aria-label="Passos do pedido">${abas.map(([id, nome]) => html`<button key=${id} type="button" aria-pressed=${id === abaAtual} onClick=${() => { mudarPasso(id); trocar(false); }}>${nome}${id === 'itens' && carrinho.quantidade > 0 && html`<span class="bolha">${carrinho.quantidade}</span>`}</button>`)}</div></div>

    ${naEsquerda && (naLista ? html`<section class="tela delivery-escolher" key="lista" aria-label="Escolher o cliente">
        <div class="tela-topo" style="padding-top:0"><h2 style="flex:1 0 100%">Quem está pedindo?</h2><${CampoBusca} busca=${busca} escolher=${escolherCliente} />${!pequena && botaoNovo}</div>
        <div class="tela-meio"><${ListaClientes} busca=${busca} escolhido=${clienteId} escolher=${escolherCliente} /></div>
        ${pequena && html`<div class="tela-pe">${botaoNovo}</div>`}</section>`
      : html`<section class="tela delivery-escolher" key="itens" aria-label="Escolher os itens">
        <div class="tela-meio delivery-produtos"><${EscolherItens} cardapio=${cardapio} carrinho=${carrinho} /></div>
        ${pequena && html`<div class="tela-pe"><button type="button" class="botao grande largo" disabled=${!carrinho.quantidade} onClick=${() => mudarPasso('conferir')}>${carrinho.quantidade ? html`Conferir o pedido<span class="valor">${reais(carrinho.total)}</span>` : 'Toque nos produtos'}</button></div>`}</section>`)}

    ${naDireita && html`<section class="tela delivery-pedido" key="pedido" aria-label="Pedido">
      ${!pequena && html`<div class="tela-topo"><h2 class="cresce">Pedido novo</h2>${(clienteId || carrinho.quantidade > 0) && html`<button type="button" class="botao claro" data-tecla="Alt+L" onClick=${limpar}><${Icone} nome="lixo" t="1.1" />Limpar</button>`}</div>`}
      <div class="tela-meio">${quem}
        ${!soQuem && html`<div class="delivery-bloco">${carrinho.quantidade ? html`<${ConferirItens} cardapio=${cardapio} carrinho=${carrinho} />
              <div style="padding-top:.6rem"><${Campo} nome="Recado para a cozinha" valor=${recadoCozinha} mudar=${mudarRecado} maxlength="200" placeholder="Só se precisar" autocomplete="off" /></div>`
            : html`<p class="suave" style="text-align:center;padding:.8rem 0">Nenhum item ainda.</p>`}</div>
          ${cupom.vale && html`<div class="coluna delivery-bloco" style="gap:.6rem"><${Beneficio} ...${cupom} usar=${async (c) => { if (c) await cupom.testar(c); mudarCodigo(c); }} /></div>`}
          <div class=${'coluna delivery-bloco' + (falta?.[0] === 'pagamento' && chamado === 'pagamento' ? ' falta' : '')} ref=${(x) => { partes.current.pagamento = x; }}><h3>Como vai pagar?</h3>
            <div class="delivery-opcoes" role="group" aria-label="Como vai pagar">${cardapio.formas.map((f, i) => html`<button key=${f.id} type="button" class="escolha" data-tecla=${i < 9 ? String(i + 1) : undefined} aria-pressed=${f.id === formaId} onClick=${() => { mudarForma(f.id); tocarForma({ dinheiro: f.tipo === 'dinheiro' }); }}><${Icone} nome=${{ dinheiro: 'dinheiro', pix: 'pix' }[f.tipo] || 'cartao'} t="1.2" />${f.nome}</button>`)}</div>
            ${forma?.tipo === 'dinheiro' && html`<${CampoDinheiro} nome="Troco para quanto?" ajuda="Deixe vazio se não precisa de troco" valor=${troco} mudar=${mudarTroco} aria-invalid=${!!erroTroco} />${erroTroco && html`<p class="aviso erro" role="alert">${erroTroco}</p>`}`}</div>`}
      </div>
      <div class="tela-pe">
        ${!soQuem && html`<div class="delivery-taxa"><span>Itens <span class="valor">${reais(carrinho.total)}</span></span><span>${tipo === 'retirada' ? 'Vem buscar, sem taxa' : endereco ? html`Taxa de entrega <span class="valor">${reais(taxa)}</span>` : 'Taxa: falta o endereço'}</span>${cupom.desconto > 0 && html`<span class="forte" style="color:var(--cor-escura)">${cupom.cupom.nome} <span class="valor">${reais(-cupom.desconto)}</span></span>`}</div>
          <div class="delivery-total"><span class="forte">Total</span><span class="valor">${reais(total)}</span></div>`}
        ${pendente ? html`<button type="button" class="botao grande largo" disabled=${pendente[0] === 'espera'} onClick=${irAoQueFalta}>${pendente[1]}</button>`
          : soQuem ? html`<button type="button" class="botao grande largo" onClick=${() => mudarPasso('conferir')}>Conferir o pedido</button>`
          : html`<${Acao} classe="grande largo" fazer=${enviar}>Enviar para a cozinha<//>`}</div>
    </section>`}

    ${janela === 'cliente' && html`<${JanelaCadastro} titulo="Cliente novo" pessoa=${pessoa} comEndereco=${tipo === 'entrega'} botao="Salvar cliente" salvar=${salvarCliente} fechar=${() => abrir('')} />`}
    ${janela === 'endereco' && html`<${JanelaCadastro} titulo="Endereço novo" comEndereco botao="Salvar este endereço" salvar=${salvarEndereco} fechar=${() => abrir('')} />`}
  </div>`;
}
