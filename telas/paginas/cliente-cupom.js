// =====================================================================
// CLIENTE, PRÊMIO E CUPOM no pedido. Usado no Caixa e no Delivery.
//   useCupom(...)     pergunta ao servidor qual desconto vale, enquanto o pedido é montado
//   <Beneficio>       mostra o prêmio ou cupom, quantos pedidos faltam e o botão "Tem um cupom?"
//   <ClienteDaConta>  escolhe de quem é o pedido (no Delivery o cliente já é escolhido na tela)
// =====================================================================
import { html, useRef, useState, api, novaChave, useDados, reais, telefone, Acao, Campo, Janela } from '/base.js';
import { Icone } from '/icones.js';
import { useBuscaClientes, CampoBusca, ListaClientes, JanelaCadastro, pareceTelefone } from '/paginas/clientes.js';

const ESTILO = html`<style>
.beneficio { display: flex; align-items: center; flex-wrap: wrap; gap: .5rem .7rem; border-radius: 14px; padding: .55rem .8rem; background: var(--amarelo-claro); border: 1.5px solid #EBCB85; overflow-wrap: anywhere; line-height: 1.25; } .beneficio > .cresce { flex-basis: 8rem; } .beneficio .icone { color: #6B4A00; }
.beneficio.quem { background: var(--fundo); border-color: var(--fundo); } .beneficio.quem .icone { color: var(--suave); } .beneficio .botao { min-height: 2.5rem; padding: .25rem .8rem; }</style>`;

// codigo: null = o servidor escolhe o melhor prêmio; '' = não usar nada; 'X' = usar este código
export function useCupom({ ligado, clienteId, tipo, taxa = 0, carrinho, codigo }) {
  const pergunta = (c) => '/fidelidade/ver?' + new URLSearchParams({ tipo, cliente: clienteId || 0, subtotal: carrinho.total, taxa, itens: JSON.stringify(carrinho.itens.map((i) => [i.produto.id, i.preco])), ...(c !== null && { codigo: c }) });
  const vale = ligado && carrinho.quantidade > 0;
  const { dados } = useDados(vale && (clienteId || codigo) ? pergunta(codigo) : null);
  // Enquanto a resposta nova não chega, o prêmio continua na tela, sem piscar
  const antes = useRef(null); if (dados || !vale || !(clienteId || codigo)) antes.current = dados || null;
  const b = antes.current;
  return { vale, cliente: b?.cliente || null, cupom: b?.cupom || null, erro: b?.erro || '', desconto: b?.cupom?.desconto || 0,
    // Confere um código digitado, antes de aceitar
    testar: async (c) => { const r = await api(pergunta(c)); if (r.erro) throw new Error(r.erro); },
    // Na hora de gravar: pergunta de novo, para não gravar com um desconto que mudou agora há pouco
    final: async () => { if (!vale || !(clienteId || codigo)) return {}; const r = await api(pergunta(codigo)); if (r.erro) throw new Error(r.erro); return r.cupom ? { cupom: r.cupom.codigo } : {}; } };
}

// Grava a venda uma vez só. Mesmo pedido = mesma chave E mesmo cupom: se a conexão cair e a pessoa tentar de novo,
// o servidor reconhece o envio. (Perguntar o cupom outra vez daria "já usado" e gravaria uma segunda venda.)
export function useEnvio() {
  const envio = useRef(null);
  // extra = o que muda de um botão para o outro sem mudar o pedido ("cozinha"). Fica fora da comparação: assim, se a
  // conexão cair e a pessoa tocar no outro botão, a chave é a mesma e o pedido não é gravado duas vezes.
  return async (pedido, cupom, extra) => {
    const conteudo = JSON.stringify(pedido);
    if (envio.current?.conteudo !== conteudo) envio.current = { conteudo, chave: novaChave(), mais: null };
    const e = envio.current; e.mais ??= await cupom.final();
    try { const v = await api('/vendas', { ...pedido, ...e.mais, ...extra, chave: e.chave }); envio.current = null; return v; }
    catch (erro) { if (erro.status >= 400 && erro.status < 500) envio.current = null; throw erro; } // o servidor recusou, então nada foi gravado
  };
}

// usar(codigo) escolhe um cupom, ou tira com ''. Se o código não serve, usar() para com o erro.
export function Beneficio({ cliente, cupom, erro, usar }) {
  const [aberta, abrir] = useState(false);
  const outros = cupom ? [] : cliente?.premios || [];
  return html`${ESTILO}
    ${cupom ? html`<div class="beneficio" role="status"><${Icone} nome="presente" /><span class="cresce"><b>${cupom.nome}: ${cupom.texto}</b>${cupom.desconto === 0 && html`<br />Não vale para este pedido do jeito que está.`}</span><${Acao} classe="claro" aria-label="Tirar o cupom" fazer=${() => usar('')}>Tirar<//></div>`
      : erro && html`<div class="beneficio" role="alert"><span class="cresce">${erro}</span><${Acao} classe="claro" aria-label="Tirar o cupom" fazer=${() => usar('')}>Tirar<//></div>`}
    ${outros.slice(0, 3).map((p) => html`<div key=${p.codigo} class="beneficio"><${Icone} nome="presente" /><span class="cresce"><b>${p.premio ? 'Tem prêmio' : 'Tem oferta'}: ${p.texto}</b></span><${Acao} classe="claro" aria-label=${`Usar: ${p.texto}`} fazer=${() => usar(p.codigo)}>Usar<//></div>`)}
    ${!cupom && !outros.length && cliente?.precisa > 0 && html`<p class="suave">Fez <b>${cliente.feitos} de ${cliente.precisa}</b> pedidos. ${cliente.faltam === 1 ? 'Falta 1' : `Faltam ${cliente.faltam}`} para ganhar ${cliente.ganha}.</p>`}
    ${!cupom && html`<button type="button" class="botao claro" data-tecla="Alt+U" onClick=${() => abrir(true)}><${Icone} nome="desconto" t="1.1" />Tem um cupom?</button>`}
    ${aberta && html`<${JanelaCodigo} usar=${usar} fechar=${() => abrir(false)} />`}`;
}
function JanelaCodigo({ usar, fechar }) {
  const [codigo, mudar] = useState(''), [erro, porErro] = useState('');
  const conferir = async () => { porErro(''); try { await usar(codigo.trim()); fechar(); } catch (e) { porErro(e.message); } };
  return html`<${Janela} titulo="Cupom de desconto" fechar=${fechar} pe=${html`<${Acao} classe="grande largo" disabled=${!codigo.trim()} fazer=${conferir}>Usar o cupom<//>`}>
    <${Campo} nome="Código do cupom" ajuda="Se o cupom é só de um cliente, escolha o cliente antes." maxlength="30" autocomplete="off" style="text-transform:uppercase;font-weight:700" valor=${codigo} mudar=${(v) => { mudar(v); porErro(''); }} />
    ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}<//>`;
}

// cliente = { nome, telefone } ou null.  escolher(id) recebe o número do cliente, ou null para tirar
export function ClienteDaConta({ cliente, escolher }) {
  const [aberta, abrir] = useState(false);
  return html`${ESTILO}${cliente ? html`<div class="beneficio quem"><${Icone} nome="pessoa" /><span class="cresce"><b>${cliente.nome}</b><br /><span class="valor">${telefone(cliente.telefone)}</span></span><button type="button" class="botao claro" aria-label="Trocar o cliente" data-tecla="Alt+C" onClick=${() => abrir(true)}>Trocar</button></div>`
      : html`<button type="button" class="botao claro" data-tecla="Alt+C" onClick=${() => abrir(true)}><${Icone} nome="pessoa" t="1.1" />Escolher o cliente</button>`}
    ${aberta && html`<${JanelaCliente} tem=${!!cliente} escolher=${escolher} fechar=${() => abrir(false)} />`}`;
}
function JanelaCliente({ tem, escolher, fechar }) {
  const busca = useBuscaClientes(), [novo, criar] = useState(false), digitado = busca.texto.trim(), fone = pareceTelefone(digitado);
  const pegar = async (id) => { await escolher(id); fechar(); };
  if (novo) return html`<${JanelaCadastro} titulo="Cliente novo" pessoa=${{ nome: busca.ninguem && !fone ? digitado : '', telefone: busca.ninguem && fone ? Formatos.digitar('telefone', digitado).texto : '' }} botao="Salvar cliente" salvar=${async ({ nome, telefone: t, ofertas }) => { const c = await api('/clientes', { nome, telefone: t, ofertas }); await pegar(c.id); }} fechar=${() => criar(false)} />`;
  return html`<${Janela} titulo="Quem é o cliente?" largura="40rem" fechar=${fechar} pe=${html`<div class="linha quebra"><button type="button" class=${'botao cresce' + (busca.ninguem ? '' : ' claro')} data-tecla="Alt+N" onClick=${() => criar(true)}><${Icone} nome="novo-cliente" t="1.15" />Cliente novo</button>${tem && html`<${Acao} classe="claro cresce" fazer=${() => pegar(null)}>Tirar o cliente<//>`}</div>`}>
    <${CampoBusca} busca=${busca} escolher=${pegar} /><div style="min-height:12rem"><${ListaClientes} busca=${busca} escolher=${pegar} /></div><//>`;
}
