// =====================================================================
// FIDELIDADE: três partes
//   Campanhas     "a cada 5 pedidos, o cliente ganha R$ 10,00 de desconto"
//   Cupons        códigos que o cliente diz para ganhar desconto
//   Quem chamar   clientes que o programa sugere, com a mensagem pronta para o WhatsApp
// As contas do desconto ficam no servidor (servidor/fidelidade.js). Aqui só se cria e se mostra.
// =====================================================================
import { html, useState, api, useDados, reais, centavos, paraCampo, recado, hoje, Acao, Campo, CampoDinheiro, Lista, SimNao, Janela, Confirmar, Espera } from '/base.js';
import { Icone } from '/icones.js';

const ESTILO = `
.fid-meio { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 1rem; align-items: start; align-content: start; } .fid-meio.um { grid-template-columns: minmax(0, 1fr); }
.fid-frase { font-size: 1.45rem; line-height: 1.2; font-weight: 750; letter-spacing: -.015em; overflow-wrap: anywhere; }
.fid-numeros { display: grid; grid-template-columns: repeat(auto-fit, minmax(6.5rem, 1fr)); gap: .6rem 1rem; border-top: 1px solid var(--fio); padding-top: .9rem; } .fid-numeros b { display: block; font-size: 1.5rem; line-height: 1.15; font-weight: 780; letter-spacing: -.02em; } .fid-numeros span { color: var(--suave); font-size: .92rem; }
.fid-selos { display: flex; flex-wrap: wrap; gap: .3rem; } .fid-selos i { width: 1.45rem; height: 1.45rem; border-radius: 50%; display: grid; place-items: center; border: 2px dashed #9AA8A0; }
.fid-selos i.feito { background: var(--cor); border: 0; color: var(--sobre-cor); } .fid-selos i.presente { background: var(--amarelo); border: 0; color: #4A3500; } .fid-selos.grande i { width: 2.2rem; height: 2.2rem; }
.fid-perto { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .4rem .8rem; padding: .65rem 0; border-top: 1px solid var(--fio); overflow-wrap: anywhere; }
.fid-cupom { padding: 0; display: grid; grid-template-columns: minmax(9rem, 13rem) minmax(0, 1fr) auto; overflow: hidden; } .fid-cupom > * { padding: .9rem 1rem; } .fid-cupom > :last-child { display: flex; align-items: center; }
.fid-codigo { background: var(--cor-clara); color: var(--cor-escura); border-right: 2px dashed #A9B8B0; font-size: 1.15rem; font-weight: 800; overflow-wrap: anywhere; display: flex; flex-direction: column; justify-content: center; align-items: flex-start; gap: .3rem; } .fid-parado .fid-codigo { background: #E9EEEB; color: #3B4740; }
.fid-pessoa { font: inherit; color: inherit; text-align: left; cursor: pointer; background: #FFF; border: 1.5px solid var(--fio); border-radius: 14px; box-shadow: var(--sombra); padding: .8rem 1rem; display: flex; align-items: center; gap: .8rem; width: 100%; overflow-wrap: anywhere; } .fid-pessoa:hover { border-color: var(--cor); }
.fid-monte { background: var(--cor-clara); border-radius: 14px; padding: .9rem 1rem; display: flex; flex-wrap: wrap; align-items: center; gap: .5rem .7rem; font-size: 1.15rem; font-weight: 650; } .fid-monte input { font: inherit; font-weight: 780; font-size: 1.3rem; text-align: center; width: 4.2rem; min-height: 3rem; border: 2px solid var(--cor); border-radius: 12px; color: var(--cor-escura); background: #FFF; }
.fid-opcoes { display: flex; flex-wrap: wrap; gap: .5rem; } .fid-dois { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 13rem), 1fr)); gap: .8rem; align-items: start; }
.fid-mensagem { background: #E7F6EC; border-radius: 14px; padding: .9rem 1rem; white-space: pre-wrap; overflow-wrap: anywhere; }
@media (max-width: 900px) { .fid-meio { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 760px) { .fid-topo .abas { order: 2; width: 100%; } .fid-topo .abas { flex-wrap: wrap; } .fid-topo .abas button { flex: 1 1 auto; justify-content: center; padding: .3rem .4rem; } .fid-cupom { grid-template-columns: minmax(0, 1fr); } .fid-codigo { border-right: 0; border-bottom: 2px dashed #A9B8B0; } .fid-cupom > :last-child { padding-top: 0; } }`;

const ONDE = { todos: 'Todos os pedidos', delivery: 'Só delivery', restaurante: 'Só no restaurante' };
const dataBr = (d) => d.split('-').reverse().join('/');
const ganha = (x) => `ganha ${x.texto}`;

// Bolinhas dos pedidos: cheia = já fez; presente = o prêmio. Com mais de 10 viram um número.
export const Selos = ({ feitos, precisa, grande }) => (precisa > 10 ? html`<b class="valor">${feitos} de ${precisa}</b>`
  : html`<span class=${'fid-selos' + (grande ? ' grande' : '')} role="img" aria-label=${`${feitos} de ${precisa} pedidos`}>${Array.from({ length: precisa }, (_, i) => html`<i key=${i} class=${i < feitos ? 'feito' : i === precisa - 1 ? 'presente' : ''}>${i < feitos ? html`<${Icone} nome="certo" t=${grande ? 1.2 : 0.85} />` : i === precisa - 1 && html`<${Icone} nome="presente" t=${grande ? 1.2 : 0.85} />`}</i>`)}</span>`);

export function Fidelidade() {
  const { dados, erro } = useDados('/fidelidade'), { dados: chamar, erro: erroChamar } = useDados('/fidelidade/sugestoes'), { dados: cardapio } = useDados('/cardapio');
  const [aba, mudarAba] = useState('campanhas'); // 'campanhas' | 'cupons' | 'chamar'
  const [janela, abrir] = useState(null);        // { campanha } | { cupom } | { pessoa } | 'regras'
  const fechar = () => abrir(null), quantos = chamar?.lista.length || 0;
  if (!dados || !cardapio) return html`<div class="tela"><div class="tela-topo"><h1>Fidelidade</h1></div><div class="tela-meio"><${Espera} erro=${erro} /></div></div>`;
  const novo = { campanhas: ['mais', 'Nova campanha', { campanha: {} }], cupons: ['mais', 'Novo cupom', { cupom: {} }], chamar: ['ajustes', 'Mudar as regras', 'regras'] }[aba];
  const Meio = { campanhas: Campanhas, cupons: Cupons, chamar: QuemChamar }[aba];
  return html`<div class="tela"><style>${ESTILO}</style>
    <div class="tela-topo fid-topo"><h1>Fidelidade</h1>
      <div class="abas" role="group" aria-label="O que mostrar">${[['campanhas', 'Campanhas'], ['cupons', 'Cupons'], ['chamar', 'Quem chamar']].map(([id, nome]) => html`<button key=${id} type="button" aria-pressed=${aba === id} onClick=${() => mudarAba(id)}>${nome}${id === 'chamar' && quantos > 0 && html`<span class="bolha">${quantos}</span>`}</button>`)}</div>
      <button type="button" class=${'botao' + (aba === 'chamar' ? ' claro' : '')} data-tecla="Alt+N" disabled=${aba === 'chamar' && !chamar} onClick=${() => abrir(novo[2])}><${Icone} nome=${novo[0]} t="1.15" />${novo[1]}</button></div>
    <div class="tela-meio"><${Meio} dados=${dados} chamar=${chamar} erro=${erroChamar} abrir=${abrir} /></div>
    ${janela?.campanha && html`<${JanelaCampanha} c=${janela.campanha} produtos=${cardapio.produtos} fechar=${fechar} />`}
    ${janela?.cupom && html`<${JanelaCupom} c=${janela.cupom} produtos=${cardapio.produtos} fechar=${fechar} />`}
    ${janela?.pessoa && html`<${JanelaChamar} pessoa=${janela.pessoa} dias=${chamar.config.fid_validade} fechar=${fechar} />`}
    ${janela === 'regras' && html`<${JanelaRegras} config=${chamar.config} fechar=${fechar} />`}</div>`;
}

const mudarSituacao = (tabela, id, situacao, aviso) => async () => { await api(`/fidelidade/${tabela}/${id}/situacao`, { situacao }); recado(aviso); };

// ---------- Campanhas ----------
function Campanhas({ dados, abrir }) {
  if (!dados.campanhas.length) return html`<div class="vazio"><${Icone} nome="presente" t="3" /><p>Crie uma campanha para o cliente voltar mais vezes.<br />Exemplo: a cada 5 pedidos, ele ganha R$ 10,00 de desconto.</p>
    <button type="button" class="botao grande" onClick=${() => abrir({ campanha: {} })}>Criar a primeira campanha</button></div>`;
  const numero = (v, texto) => html`<div><b class="valor">${v}</b><span>${texto}</span></div>`;
  return html`<div class=${'fid-meio' + (dados.perto.length ? '' : ' um')}>
    <div class="coluna">${dados.campanhas.map((c) => { const ligada = c.situacao === 'ligada'; return html`<section key=${c.id} class="cartao coluna" aria-label=${`Campanha: a cada ${c.pedidos} pedidos`}>
      <div class="linha entre quebra"><span class=${'etiqueta' + (ligada ? ' verde' : '')}>${ligada ? 'Funcionando' : 'Pausada'}</span><span class="suave">${ONDE[c.onde]}</span></div>
      <div class="fid-frase">A cada ${c.pedidos} pedidos, o cliente ${ganha(c)}</div>
      ${ligada && c.pedidos <= 10 && html`<${Selos} feitos=${c.pedidos - 1} precisa=${c.pedidos} grande />`}
      <p class="suave">${c.minimo ? `Contam pedidos de ${reais(c.minimo)} ou mais.` : 'Conta qualquer pedido pago com o nome do cliente.'} ${c.dias ? `O prêmio vale por ${c.dias} dias.` : 'O prêmio não vence.'}</p>
      <div class="fid-numeros">${numero(c.clientes, 'participando')}${numero(c.premios, 'prêmios ganhos')}${numero(c.usados, 'prêmios usados')}${numero(reais(c.descontado), 'de desconto')}</div>
      <div class="linha quebra"><button type="button" class="botao claro" onClick=${() => abrir({ campanha: c })}><${Icone} nome="lapis" t="1.1" />Mudar</button>
        <${Acao} classe="claro" fazer=${mudarSituacao('campanhas', c.id, ligada ? 'pausar' : 'ligar', ligada ? 'Campanha pausada. Os prêmios já ganhos continuam valendo.' : 'Campanha ligada.')}>${ligada ? 'Pausar' : 'Ligar'}<//></div></section>`; })}</div>
    ${dados.perto.length > 0 && html`<section class="cartao"><h2 style="margin-bottom:.6rem">Perto de ganhar</h2>${dados.perto.map((p, i) => html`<div key=${i} class="fid-perto"><div><div class="forte">${p.nome}</div><div class="suave">${p.faltam === 1 ? 'Falta 1 pedido' : `Faltam ${p.faltam} pedidos`}</div></div><${Selos} feitos=${p.feitos} precisa=${p.precisa} /></div>`)}</section>`}</div>`;
}

// ---------- O que o cliente ganha: a parte igual em campanha e cupom ----------
// f = o que está escrito na tela (textos). lerPremio(f) transforma no que o servidor espera, ou diz o que falta.
const paraTela = (x) => ({ premio: x.premio || 'reais', valor: x.premio === 'reais' ? paraCampo(x.valor) : x.premio === 'pct' ? String(x.valor) : '', produto_id: x.produto_id || '', onde: x.onde || 'todos', minimo: x.minimo ? paraCampo(x.minimo) : '' });
const inteiro = (t) => (/^\d{1,7}$/.test(String(t).trim()) ? Number(t) : null);
function lerPremio(f) {
  const valor = f.premio === 'reais' ? centavos(f.valor) : f.premio === 'pct' ? inteiro(f.valor) : 0, minimo = f.minimo.trim() ? centavos(f.minimo) : 0;
  const falta = ['reais', 'pct'].includes(f.premio) && !valor ? 'Diga o valor do desconto' : f.premio === 'pct' && valor > 100 ? 'O desconto vai até 100%' : f.premio === 'produto' && !f.produto_id ? 'Escolha o produto' : minimo === null ? 'Corrija o pedido mínimo' : '';
  return { falta, envio: { premio: f.premio, valor, produto_id: Number(f.produto_id) || undefined, onde: f.premio === 'entrega' ? 'delivery' : f.onde, minimo } };
}
function EscolherPremio({ f, mudar, produtos }) {
  const opcoes = (nome, lista, campo) => html`<div class="coluna" style="gap:.45rem"><h3>${nome}</h3><div class="fid-opcoes" role="group" aria-label=${nome}>${lista.map(([v, t]) => html`<button key=${v} type="button" class="escolha" aria-pressed=${f[campo] === v} onClick=${() => mudar({ [campo]: v, ...(campo === 'premio' && { valor: '' }) })}>${t}</button>`)}</div></div>`;
  return html`${opcoes('O que ele ganha?', [['reais', 'Desconto em reais'], ['pct', 'Desconto em %'], ['entrega', 'Entrega grátis'], ['produto', 'Um produto']], 'premio')}
    ${f.premio === 'reais' && html`<${CampoDinheiro} nome="Quanto de desconto?" ajuda="Em reais. Exemplo: 10,00" valor=${f.valor} mudar=${(valor) => mudar({ valor })} />`}
    ${f.premio === 'pct' && html`<${Campo} nome="Quantos % de desconto?" ajuda="Exemplo: 10" inputmode="numeric" maxlength="3" autocomplete="off" valor=${f.valor} mudar=${(valor) => mudar({ valor })} />`}
    ${f.premio === 'produto' && html`<${Lista} nome="Qual produto?" ajuda="Sai de graça uma unidade, sem os adicionais" valor=${f.produto_id} mudar=${(produto_id) => mudar({ produto_id })} opcoes=${[['', 'Escolha o produto'], ...produtos.map((p) => [p.id, `${p.nome}: ${reais(p.preco)}`])]} />`}
    ${f.premio !== 'entrega' && opcoes('Onde vale?', [['todos', 'Em todos'], ['delivery', 'Só delivery'], ['restaurante', 'Só no restaurante']], 'onde')}`;
}

const Apagar = ({ tabela, id, titulo, texto, fechar }) => { const [quer, pedir] = useState(false); return html`<button type="button" class="botao perigo largo" onClick=${() => pedir(true)}><${Icone} nome="lixo" t="1.1" />Apagar</button>
  ${quer && html`<${Confirmar} titulo=${titulo} texto=${texto} botao="Apagar" fechar=${() => pedir(false)} fazer=${async () => { await mudarSituacao(tabela, id, 'apagar', 'Apagado.')(); fechar(); }} />`}`; };

function JanelaCampanha({ c, produtos, fechar }) {
  const [f, por] = useState({ ...paraTela(c), pedidos: String(c.pedidos || 5), dias: c.id ? (c.dias ? String(c.dias) : '') : '30' });
  const mudar = (x) => por((a) => ({ ...a, ...x })), { falta, envio } = lerPremio(f);
  const pedidos = inteiro(f.pedidos), dias = f.dias.trim() ? inteiro(f.dias) : 0;
  const problema = !pedidos || pedidos < 2 || pedidos > 100 ? 'Escolha de 2 a 100 pedidos' : falta || (dias === null || dias > 365 ? 'A validade vai até 365 dias' : '');
  // Quanto a campanha custa, para a pessoa não se assustar depois
  const vendido = envio.minimo * pedidos, custo = problema ? '' : f.premio === 'pct' ? `Se os pedidos forem parecidos, você dá perto de ${Math.max(1, Math.round(envio.valor / pedidos))}% do que vender.`
    : f.premio === 'reais' && vendido ? `Com pedidos de ${reais(envio.minimo)}, você dá ${reais(envio.valor)} a cada ${reais(vendido)} vendidos: perto de ${Math.max(1, Math.round(envio.valor * 100 / vendido))}%.` : '';
  const salvar = async () => { await api('/fidelidade/campanhas' + (c.id ? '/' + c.id : ''), { ...envio, pedidos, dias }); recado(c.id ? 'Campanha salva.' : 'Campanha criada. Ela já está valendo.'); fechar(); };
  return html`<${Janela} titulo=${c.id ? 'Mudar a campanha' : 'Nova campanha'} largura="42rem" fechar=${fechar} pe=${html`<${Acao} classe="grande largo" disabled=${!!problema} fazer=${salvar}>${problema || (c.id ? 'Salvar' : 'Começar a campanha')}<//>`}>
    <div class="fid-monte"><span>A cada</span><input aria-label="Quantos pedidos" inputmode="numeric" maxlength="3" autocomplete="off" value=${f.pedidos} onInput=${(e) => mudar({ pedidos: e.target.value })} /><span>pedidos, o cliente ganha um prêmio</span></div>
    <${EscolherPremio} f=${f} mudar=${mudar} produtos=${produtos} />
    <div class="fid-dois"><${CampoDinheiro} nome="Pedido mínimo para contar" ajuda="Vazio: conta qualquer pedido" valor=${f.minimo} mudar=${(minimo) => mudar({ minimo })} />
      <${Campo} nome="O prêmio vale por quantos dias?" ajuda="Vazio: não vence" inputmode="numeric" maxlength="3" autocomplete="off" valor=${f.dias} mudar=${(x) => mudar({ dias: x })} /></div>
    ${custo && html`<p class="aviso">${custo}</p>`}
    ${c.id ? html`<p class="suave">A mudança vale para os próximos prêmios. Os que já foram ganhos não mudam.</p><${Apagar} tabela="campanhas" id=${c.id} titulo="Apagar esta campanha?" texto="Os pedidos deixam de contar. Os prêmios já ganhos continuam valendo." fechar=${fechar} />`
      : html`<p class="suave">O programa conta sozinho cada pedido pago com o nome do cliente. Quando ele completa, o desconto já entra no pedido seguinte.</p>`}<//>`;
}

// ---------- Cupons ----------
function Cupons({ dados, abrir }) {
  if (!dados.cupons.length) return html`<div class="vazio"><${Icone} nome="desconto" t="3" /><p>Crie um código para divulgar. O cliente diz o código e ganha o desconto.</p><button type="button" class="botao grande" onClick=${() => abrir({ cupom: {} })}>Criar o primeiro cupom</button></div>`;
  return html`<div class="coluna">${dados.cupons.map((c) => {
    const acabou = c.limite > 0 && c.usos >= c.limite, estado = c.situacao === 'pausado' ? 'Pausado' : c.venceu ? 'Venceu' : acabou ? 'Acabou' : '';
    const regras = [c.minimo && `Pedidos a partir de ${reais(c.minimo)}`, c.onde !== 'todos' && ONDE[c.onde], c.primeiro_pedido && 'Só no primeiro pedido', c.um_por_cliente && 'Uma vez por cliente', c.vale_ate && `Até ${dataBr(c.vale_ate)}`].filter(Boolean).join('. ');
    return html`<section key=${c.id} class=${'cartao fid-cupom' + (estado ? ' fid-parado' : '')} aria-label=${`Cupom ${c.codigo}`}><div class="fid-codigo">${c.codigo}${estado && html`<span class="etiqueta">${estado}</span>`}</div>
      <div><div class="forte" style="font-size:1.1rem">${c.texto[0].toUpperCase() + c.texto.slice(1)}</div>${regras && html`<div class="suave">${regras}</div>`}<div class="forte" style="padding-top:.2rem">Usado ${c.usos}${c.limite ? ` de ${c.limite}` : ''} ${c.usos === 1 && !c.limite ? 'vez' : 'vezes'}${c.descontado > 0 ? `, ${reais(c.descontado)} de desconto` : ''}</div></div>
      <div><button type="button" class="botao claro" aria-label=${`Mudar o cupom ${c.codigo}`} onClick=${() => abrir({ cupom: c })}><${Icone} nome="lapis" t="1.1" />Mudar</button></div></section>`; })}
    <p class="suave">Um cupom por pedido: cupom e prêmio não somam.</p></div>`;
}

function JanelaCupom({ c, produtos, fechar }) {
  const [f, por] = useState({ ...paraTela(c), codigo: c.codigo || '', vale_ate: c.vale_ate || '', limite: c.limite ? String(c.limite) : '', um_por_cliente: c.id ? !!c.um_por_cliente : true, primeiro_pedido: !!c.primeiro_pedido });
  const mudar = (x) => por((a) => ({ ...a, ...x })), { falta, envio } = lerPremio(f);
  const limite = f.limite.trim() ? inteiro(f.limite) : 0, codigo = f.codigo.normalize('NFD').replace(/[^a-z0-9]/gi, '').toUpperCase();
  const problema = codigo.length < 3 ? 'Escreva o código do cupom' : falta || (limite === null ? 'Corrija o limite de usos' : f.vale_ate && f.vale_ate < hoje() ? 'A data final já passou' : '');
  const salvar = async () => { await api('/fidelidade/cupons' + (c.id ? '/' + c.id : ''), { ...envio, codigo, vale_ate: f.vale_ate, limite, um_por_cliente: f.um_por_cliente, primeiro_pedido: f.primeiro_pedido }); recado(`Cupom ${codigo} ${c.id ? 'salvo' : 'criado'}.`); fechar(); };
  const ligado = c.situacao === 'ligado';
  return html`<${Janela} titulo=${c.id ? 'Mudar o cupom' : 'Novo cupom'} largura="42rem" fechar=${fechar} pe=${html`<${Acao} classe="grande largo" disabled=${!!problema} fazer=${salvar}>${problema || (c.id ? 'Salvar' : 'Criar cupom')}<//>`}>
    <${Campo} nome="Código que o cliente vai dizer" placeholder="Ex.: VOLTA10" ajuda="Curto e fácil de falar. Só letras e números" maxlength="20" autocomplete="off" style="text-transform:uppercase;font-weight:700" valor=${f.codigo} mudar=${(x) => mudar({ codigo: x })} />
    <${EscolherPremio} f=${f} mudar=${mudar} produtos=${produtos} />
    <div class="fid-dois"><${CampoDinheiro} nome="Pedido mínimo" ajuda="Vazio: qualquer valor" valor=${f.minimo} mudar=${(minimo) => mudar({ minimo })} />
      <${Campo} nome="Vale até" ajuda="Vazio: não vence" type="date" min=${hoje()} valor=${f.vale_ate} mudar=${(vale_ate) => mudar({ vale_ate })} />
      <${Campo} nome="Quantos usos no total?" ajuda="Vazio: sem limite" inputmode="numeric" maxlength="7" autocomplete="off" valor=${f.limite} mudar=${(x) => mudar({ limite: x })} /></div>
    <${SimNao} nome="Uma vez por cliente?" ajuda="Se sim, é preciso escolher o cliente na venda." valor=${f.um_por_cliente} mudar=${(x) => mudar({ um_por_cliente: x })} />
    <${SimNao} nome="Só no primeiro pedido?" ajuda="Para atrair quem nunca pediu." valor=${f.primeiro_pedido} mudar=${(x) => mudar({ primeiro_pedido: x })} />
    ${c.id && html`<${Acao} classe="claro largo" fazer=${async () => { await mudarSituacao('cupons', c.id, ligado ? 'pausar' : 'ligar', ligado ? 'Cupom pausado.' : 'Cupom ligado.')(); fechar(); }}>${ligado ? 'Pausar este cupom' : 'Ligar este cupom'}<//>
      <${Apagar} tabela="cupons" id=${c.id} titulo=${`Apagar o cupom ${c.codigo}?`} texto="Ninguém mais consegue usar. As vendas que já usaram não mudam." fechar=${fechar} />`}<//>`;
}

// ---------- Quem chamar ----------
const COR = { sumiu: 'amarela', premio: 'azul', fiel: 'verde', falta1: '' };
function QuemChamar({ chamar, erro, abrir }) {
  if (!chamar) return html`<${Espera} erro=${erro} />`;
  if (!chamar.lista.length) return html`<div class="vazio"><${Icone} nome="recado" t="3" /><p>Ninguém para chamar agora.<br />O programa olha os pedidos e avisa aqui quando um cliente fiel sumir, tiver um prêmio parado ou merecer um agrado.<br />Só aparece quem aceitou receber ofertas. Pergunte ao cliente e marque no cadastro dele.</p></div>`;
  return html`<div class="coluna"><p class="suave">${chamar.lista.length === 1 ? 'O programa olhou os pedidos e achou 1 cliente que vale a pena chamar.' : `O programa olhou os pedidos e achou ${chamar.lista.length} clientes que vale a pena chamar.`}</p>
    ${chamar.lista.map((p) => html`<button key=${p.cliente_id} type="button" class="fid-pessoa" onClick=${() => abrir({ pessoa: p })}><span class="cresce"><span class="linha quebra" style="gap:.2rem .6rem"><b style="font-size:1.1rem">${p.nome}</b><span class=${'etiqueta ' + COR[p.tipo]}>${p.titulo}</span></span><span>${p.motivo}</span></span>
      <span style="text-align:right"><small class="suave" style="display:block">Sugestão</small><b class="valor">${p.oferta ? reais(p.oferta) : 'Lembrar'}</b></span></button>`)}</div>`;
}

function JanelaChamar({ pessoa: p, dias: padrao, fechar }) {
  const [valor, mudarValor] = useState(p.oferta ? paraCampo(p.oferta) : ''), [dias, mudarDias] = useState(String(padrao)), [pronto, mudarPronto] = useState(null);
  const v = centavos(valor), d = inteiro(dias), problema = p.oferta && !v ? 'Diga o valor do desconto' : p.oferta && (!d || d > 365) ? 'A validade vai de 1 a 365 dias' : '';
  // O programa não envia nada: só abre a conversa. Se o navegador bloquear a janela, o botão verde continua ali.
  const preparar = async () => { const r = await api('/fidelidade/chamar/' + p.cliente_id, p.oferta ? { valor: v, dias: d } : {}); mudarPronto(r); window.open(r.link, '_blank', 'noopener'); };
  const depois = (rota, corpo, aviso) => async () => { await api(rota, corpo); recado(aviso); fechar(); };
  return html`<${Janela} titulo=${`Chamar ${p.nome.split(' ')[0]}`} fechar=${fechar} pe=${pronto ? html`<a class="botao grande largo" href=${pronto.link} target="_blank" rel="noopener noreferrer"><${Icone} nome="recado" />Abrir a conversa</a><button type="button" class="botao claro largo" onClick=${fechar}>Pronto</button>`
      : html`<${Acao} classe="grande largo" disabled=${!!problema} fazer=${preparar}>${problema || html`<${Icone} nome="recado" />Abrir no WhatsApp`}<//>
        <div class="linha quebra"><${Acao} classe="claro cresce" fazer=${depois('/fidelidade/agora-nao/' + p.cliente_id, {}, 'Certo. Só volta a aparecer daqui a 30 dias.')}>Agora não<//><${Acao} classe="claro cresce" fazer=${depois(`/clientes/${p.cliente_id}/ofertas`, { quer: false }, 'Anotado. Este cliente não aparece mais aqui.')}>Não quer ofertas<//></div>`}>
    ${pronto ? html`<p class="forte">A mensagem está pronta. Confira e envie na conversa do WhatsApp. Se ela não abriu, toque no botão abaixo.</p><div class="fid-mensagem">${pronto.mensagem}</div>`
      : html`<p class="forte" style="font-size:1.1rem">${p.motivo}</p>
        ${p.oferta > 0 && html`<div class="fid-dois"><${CampoDinheiro} nome="Desconto" valor=${valor} mudar=${mudarValor} /><${Campo} nome="Vale por quantos dias?" inputmode="numeric" maxlength="3" autocomplete="off" valor=${dias} mudar=${mudarDias} /></div>`}
        <p class="suave">${p.oferta ? 'O programa cria um código só para esta pessoa e abre a conversa com a mensagem pronta.' : 'O programa abre a conversa com o lembrete pronto, sem criar desconto novo.'} Você confere e envia.</p>`}<//>`;
}

function JanelaRegras({ config, fechar }) {
  const [f, por] = useState({ fid_vezes: String(config.fid_vezes), fid_dias: String(config.fid_dias), fid_validade: String(config.fid_validade), fid_valor: paraCampo(config.fid_valor), fid_valor_sumido: paraCampo(config.fid_valor_sumido) });
  const campo = (k) => ({ valor: f[k], mudar: (v) => por((a) => ({ ...a, [k]: v })) }), numero = (nome, k, ajuda) => html`<${Campo} nome=${nome} ajuda=${ajuda} inputmode="numeric" maxlength="4" autocomplete="off" ...${campo(k)} />`;
  const falta = ['fid_vezes', 'fid_dias', 'fid_validade'].some((k) => !inteiro(f[k])) || !centavos(f.fid_valor) || !centavos(f.fid_valor_sumido);
  const salvar = async () => { await api('/ajustes', { ...f, fid_valor: String(centavos(f.fid_valor)), fid_valor_sumido: String(centavos(f.fid_valor_sumido)) }); recado('Salvo'); fechar(); };
  return html`<${Janela} titulo="Quem o programa sugere" fechar=${fechar} pe=${html`<${Acao} classe="grande largo" disabled=${falta} fazer=${salvar}>${falta ? 'Preencha todos os campos' : 'Salvar'}<//>`}><div class="fid-dois">
    ${numero('Cliente fiel pediu quantas vezes?', 'fid_vezes', 'A partir de 2')}${numero('Sumiu depois de quantos dias?', 'fid_dias', 'Sem fazer pedido')}
    <${CampoDinheiro} nome="Oferta para o cliente fiel" ...${campo('fid_valor')} /><${CampoDinheiro} nome="Oferta para quem sumiu" ...${campo('fid_valor_sumido')} />
    ${numero('A oferta vale por quantos dias?', 'fid_validade')}</div><//>`;
}
