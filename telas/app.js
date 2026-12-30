// =====================================================================
// COMEÇO DE TUDO: decide qual tela mostrar para cada pessoa
// =====================================================================
import { html, render, useApp, useState, useEffect, useRef, useCallback, App, api, pode, esquecer, PAPEIS, recado, useDados, Janela, Acao, sobreCor } from '/base.js';
import { Icone } from '/icones.js';
import { ligarAtalhos, lerAtalhos, JanelaAtalhos } from '/atalhos.js';
import { PedidoNovo } from '/pedido-novo.js';
import { Convite } from '/convite.js';
import { useUso, DE_VENDA } from '/computador.js';
import { fazerIcone } from '/icone-online.js';
import { Instalacao } from '/paginas/instalacao.js';
import { Entrar, CriarSenha } from '/paginas/entrar.js';
import { Garcom } from '/paginas/garcom.js';
import { Motoboy } from '/paginas/motoboy.js';
import { rotaGuardada } from '/paginas/motoboy-guardado.js';
import { Caixa } from '/paginas/caixa.js';
import { FecharCaixa } from '/paginas/fechar-caixa.js';
import { Delivery } from '/paginas/delivery.js';
import { Entregas } from '/paginas/entregas.js';
import { Cozinha } from '/paginas/cozinha.js';
import { Clientes } from '/paginas/clientes.js';
import { Fidelidade } from '/paginas/fidelidade.js';
import { Estoque } from '/paginas/estoque.js';
import { Relatorios } from '/paginas/relatorios.js';
import { Lojas } from '/paginas/lojas.js';
import { Ajustes } from '/paginas/ajustes.js';
import { Manual } from '/paginas/manual.js';

// Telas do menu: [endereço, nome, ícone, quem pode, componente, só aparece se...]
const MENU = [
  ['caixa', 'Caixa', 'loja', 'atendente', Caixa],
  ['mesas', 'Mesas', 'mesas', 'garcom', Garcom, 'usa_mesas'],
  ['delivery', 'Delivery', 'pedido', 'atendente', Delivery, 'usa_delivery'],
  ['entregas', 'Entregas', 'moto', 'atendente', Entregas],
  ['cozinha', 'Cozinha', 'cozinha', 'atendente', Cozinha],
  ['clientes', 'Clientes', 'clientes', 'atendente', Clientes],
  ['fidelidade', 'Fidelidade', 'presente', 'gestor', Fidelidade],
  ['fechar', 'Abrir e fechar', 'cadeado', 'atendente', FecharCaixa],
  ['estoque', 'Estoque', 'estoque', 'gestor', Estoque],
  ['relatorios', 'Relatórios', 'grafico', 'gestor', Relatorios],
  ['lojas', 'Lojas', 'lojas', 'gestor', Lojas, 'matriz'],
  ['ajustes', 'Ajustes', 'ajustes', 'gestor', Ajustes],
  ['manual', 'Manual', 'ajuda', 'atendente', Manual],
];
// Tecla de cada tela. F10 é o botão principal (telas/atalhos.js) e F11 é a tela cheia do navegador
const TECLA = { caixa: 'F1', mesas: 'F2', delivery: 'F3', entregas: 'F4', clientes: 'F5', fechar: 'F6', estoque: 'F7', relatorios: 'F8', ajustes: 'F9', fidelidade: 'Alt+F', lojas: 'Alt+O', cozinha: 'Alt+Z', manual: 'F12' };
const NA_BARRA = 4; // no celular cabem 4 telas na barra de baixo; o resto fica em "Mais"

// popover = o navegador mostra por cima de tudo, até de uma janela aberta
function Recado({ texto, erro }) {
  const ref = useRef();
  useEffect(() => { ref.current.showPopover?.(); }, []);
  return html`<div ref=${ref} popover="manual" class=${'recado' + (erro ? ' erro' : '')} role=${erro ? 'alert' : 'status'}>${texto}</div>`;
}

function Principal() {
  const [inicio, mudarInicio] = useState(null);
  const [erro, mudarErro] = useState('');
  const [tela, mudarTela] = useState(location.hash.slice(1));
  const [aviso, mudarAviso] = useState(null);
  const [semRede, mudarRede] = useState(false), uso = useUso();

  const recarregarTudo = useCallback(async () => {
    try { const i = await api('/inicio'); mudarInicio(i); mudarErro(''); return i; } catch (e) { mudarErro(e.message); }
  }, []);
  useEffect(() => {
    recarregarTudo();
    const saiu = () => mudarInicio((i) => i && { ...i, eu: null });
    const hash = () => mudarTela(location.hash.slice(1));
    let relogio; const mostrar = (e) => { clearTimeout(relogio); mudarAviso({ ...e.detail, vez: Date.now() }); relogio = setTimeout(() => mudarAviso(null), e.detail.erro ? 6000 : 3000); };
    window.addEventListener('saiu', saiu); window.addEventListener('hashchange', hash); window.addEventListener('recado', mostrar); hash(); // o endereço pode ter mudado antes de começarmos a escutar
    return () => { window.removeEventListener('saiu', saiu); window.removeEventListener('hashchange', hash); window.removeEventListener('recado', mostrar); };
  }, []);

  // Se a primeira tentativa falhou, continua tentando
  useEffect(() => { if (inicio || !erro) return; const r = setInterval(recarregarTudo, 3000); return () => clearInterval(r); }, [inicio, erro]);

  // Linha direta com o servidor: quando algo muda, todas as telas se atualizam
  const idEu = inicio?.eu && !inicio.eu.trocar_pin ? inicio.eu.id : 0;
  useEffect(() => {
    if (!idEu) return;
    let e, ouviu = 0;
    const avisar = (m) => { ouviu = Date.now(); if (m?.data === 'inicio') recarregarTudo(); window.dispatchEvent(new Event('mudou')); };
    const ligar = () => {
      e?.close(); ouviu = Date.now(); e = new EventSource('/api/eventos');
      e.onmessage = avisar; e.addEventListener('vivo', () => { ouviu = Date.now(); });
      // Ao abrir, busca de novo: o que mudou entre ler a tela e abrir a ligação não teria aviso
      e.onopen = () => { mudarRede(false); avisar(); recarregarTudo(); }; e.onerror = () => mudarRede(true);
    };
    // O servidor dá sinal a cada 15 segundos. Celular que dormiu, ou uma rede ruim, pode parar a ligação sem avisar:
    // sem sinal, ou ao voltar para o programa, a tela busca tudo de novo e a ligação recomeça.
    const conferir = () => { if (!document.hidden && Date.now() - ouviu > 20_000) { ligar(); avisar(); } };
    const voltou = () => { if (document.hidden) return; if (Date.now() - ouviu > 16_000) ligar(); avisar(); };
    ligar(); const relogio = setInterval(conferir, 5000);
    document.addEventListener('visibilitychange', voltou); window.addEventListener('pageshow', voltou);
    return () => { clearInterval(relogio); document.removeEventListener('visibilitychange', voltou); window.removeEventListener('pageshow', voltou); e.close(); mudarRede(false); };
  }, [idEu]);

  useEffect(() => {
    const c = inicio?.config || rotaGuardada()?.config; if (!c) return; const raiz = document.documentElement;
    raiz.style.setProperty('--cor', c.cor); raiz.style.setProperty('--sobre-cor', sobreCor(c.cor));
    raiz.className = 'letra-' + c.letra; document.title = c.nome_programa;
  }, [inicio]);

  // Logo ou cor mudou (ou o programa acabou de ser atualizado): desenha o ícone do cardápio online. Se não der, tenta ao abrir de novo
  const falta = inicio?.icone_falta;
  useEffect(() => { if (falta) fazerIcone(falta, inicio.config).catch(() => {}); }, [falta]);

  const pedacoAviso = aviso && html`<${Recado} key=${aviso.vez} ...${aviso} />`;
  // Motoboy na rua, sem o Wi-Fi do restaurante: abre a rota guardada no celular
  const naRua = !inicio && rotaGuardada();
  if (naRua) return html`<${App.Provider} value=${{ ...naRua, semServidor: true, ir: () => {}, recarregarTudo, sair: () => api('/sair', {}) }}><${Motoboy} />${pedacoAviso}<//>`;
  if (!inicio) return html`<div class="centro">${erro ? html`<p class="aviso erro">${erro}</p>` : 'Abrindo...'}</div>`;

  const { eu, config } = inicio, retaguarda = uso === 'retaguarda';
  const ir = (t) => { location.hash = t; };
  const sair = async () => { await api('/sair', {}); ir(''); await recarregarTudo(); };
  const app = { inicio, eu, config, ir, sair, recarregarTudo, semServidor: semRede };
  let corpo;
  if (!inicio.configurado || tela === 'celulares-prontos') corpo = html`<${Instalacao} />`; // o último passo da instalação já tem o Admin dentro
  else if (!eu) corpo = html`<${Entrar} />`;
  else if (eu.trocar_pin) corpo = html`<${CriarSenha} />`;
  else if (retaguarda && !pode(eu, 'gestor')) corpo = html`<${SoGerencia} sair=${sair} />`;
  else if (eu.papel === 'motoboy') corpo = html`<${Motoboy} />`;
  else if (eu.papel === 'cozinha') corpo = html`<${Cozinha} />`;
  else if (eu.papel === 'garcom') corpo = html`<${Garcom} />`;
  else corpo = html`<${Casca} tela=${tela} sair=${sair} retaguarda=${retaguarda} />`;
  return html`<${App.Provider} value=${app}><div class="com-aviso">${semRede && eu?.papel !== 'motoboy' && html`<div class="sem-rede" role="alert">Sem conexão com o caixa. Tentando de novo...</div>`}<div>${corpo}</div></div>${inicio.configurado && html`<${Convite} nome=${config.nome_programa} apk=${inicio.apk} />`}${pedacoAviso}<//>`;
}

// ---------- Menu ao lado (no celular, embaixo) e a tela escolhida ----------
// Um atendente entrou no computador da gerência
const SoGerencia = ({ sair }) => html`<main class="tela"><div class="tela-meio"><div class="vazio" style="min-height:100%"><${Icone} nome="grafico" t="3" /><h1 style="color:var(--texto)">Este computador é da retaguarda</h1><p style="max-width:30rem">Aqui entram só o Admin e o gestor. Para vender, use o computador do caixa.</p></div></div>
  <div class="tela-pe" style="display:flex;justify-content:center"><${Acao} classe="grande" fazer=${sair}><${Icone} nome="sair" t="1.15" />Sair<//></div></main>`;

function Casca({ tela, sair, retaguarda }) {
  const { inicio, eu, config, ir } = useApp();
  const [mais, abrirMais] = useState(false);
  const [adiada, adiar] = useState(''); // versão em que a pessoa tocou em "Depois"
  const [atualizando, perguntar] = useState(false);
  const [atalhos, verAtalhos] = useState(null);
  const nova = inicio.versao_nova;
  useEffect(() => () => esquecer(''), []); // saiu da conta: o próximo usuário começa do zero
  // "Depois" esconde a faixa por 4 horas; o botão do menu continua lá
  useEffect(() => { if (!adiada) return; const r = setTimeout(() => adiar(''), 4 * 3600e3); return () => clearTimeout(r); }, [adiada]);
  const { dados: entregas } = useDados('/entregas'), { dados: contas } = useDados('/vendas/abertas');
  const menu = MENU.filter(([, , , papel, , ligado]) => pode(eu, papel) && (!ligado || (ligado === 'matriz' ? config.tipo_loja === 'matriz' : config[ligado] === '1')))
    .filter(([id]) => !retaguarda || !DE_VENDA.includes(id));
  if (retaguarda) { const primeiras = ['lojas', 'relatorios']; menu.sort((a, b) => (primeiras.indexOf(b[0]) >= 0) - (primeiras.indexOf(a[0]) >= 0) || primeiras.indexOf(a[0]) - primeiras.indexOf(b[0])); } // a gerência abre nos números
  const atual = menu.find(([id]) => id === (tela.startsWith('levar-') ? 'entregas' : tela.split('/')[0])) || menu[0], Tela = atual[4];
  // Bolinha amarela: quantas coisas esperam alguém naquela tela
  const esperando = { caixa: contas?.filter((v) => v.quer_conta).length, entregas: entregas?.filter((v) => v.entrega_status === 'novo').length, ajustes: inicio.licenca.lembrete ? 1 : 0 };
  const botao = ([id, nome, icone], classe = '') => html`<button key=${id} type="button" class=${classe} data-tecla=${TECLA[id]} aria-current=${id === atual[0] ? 'page' : undefined} onClick=${() => { ir(id); abrirMais(false); }}><${Icone} nome=${icone} />${nome}${esperando[id] > 0 && html`<span class="bolha" aria-label=${`${esperando[id]} esperando`}>${esperando[id]}</span>`}</button>`;
  const resto = menu.slice(NA_BARRA), sairAgora = () => sair().catch((e) => recado(e.message, true));
  return html`<div class="com-aviso">${nova && nova !== adiada && html`<div class="faixa-nova" role="status"><${Icone} nome="baixar" /><span>Atualização disponível<small> versão ${nova}</small></span>
      <button type="button" class="botao" onClick=${() => perguntar(true)}>Atualizar</button><button type="button" class="botao claro" onClick=${() => adiar(nova)}>Depois</button></div>`}
  <div class="casca">
    <aside class="lado"><div class="marca">${config.logo && html`<img src=${config.logo} alt="" />`}<span>${config.nome_restaurante}${config.nome_loja && html`<small style="display:block;font-weight:500;opacity:.85">${config.nome_loja}</small>`}</span></div>
      <nav aria-label="Menu">${menu.map((m, i) => botao(m, i >= NA_BARRA ? 'no-mais' : ''))}
        <button type="button" class="so-celular" aria-current=${resto.includes(atual) ? 'page' : undefined} onClick=${() => abrirMais(true)}><${Icone} nome="menu" />Mais</button></nav>
      <div class="lado-pe">
        ${nova && nova === adiada && html`<button type="button" onClick=${() => perguntar(true)}><${Icone} nome="baixar" />Atualizar o programa</button>`}
        <button type="button" class="so-teclado" data-tecla="Alt+H" onClick=${() => verAtalhos(lerAtalhos())}><${Icone} nome="teclado" />Atalhos</button>
        <button type="button" onClick=${sairAgora} aria-label=${`Sair. Você é ${eu.nome}, ${PAPEIS[eu.papel]}`}><${Icone} nome="sair" /><span>Sair<small>${eu.nome}</small></span></button></div></aside>
    <main class="palco"><${Tela} key=${atual[0]} /></main>
    ${!retaguarda && html`<${PedidoNovo} entregas=${entregas} tela=${atual[0]} />`}
    ${atalhos && html`<${JanelaAtalhos} lista=${atalhos} fechar=${() => verAtalhos(null)} />`}
    ${mais && html`<${Janela} titulo="Mais telas" fechar=${() => abrirMais(false)}>
      ${resto.map(([id, nome, icone]) => html`<button key=${id} type="button" class="escolha linha" style="min-height:3.2rem" aria-current=${id === atual[0] ? 'page' : undefined} onClick=${() => { ir(id); abrirMais(false); }}><${Icone} nome=${icone} />${nome}</button>`)}
      <button type="button" class="botao claro" onClick=${sairAgora}><${Icone} nome="sair" />Sair (${eu.nome})</button><//>`}
    ${atualizando && html`<${Janela} titulo="Atualizar agora?" fechar=${() => perguntar(false)} pe=${html`<${Acao} classe="grande largo" fazer=${async () => { await atualizar(); perguntar(false); }}>Atualizar agora<//>`}>
      <p>O programa fecha e abre de novo sozinho em alguns minutos. Enquanto isso, os celulares também param. Termine antes o pedido que está na tela.</p>
      ${contas?.length > 0 && html`<p class="aviso">${contas.length === 1 ? 'Há 1 conta aberta. Ela continua guardada.' : `Há ${contas.length} contas abertas. Elas continuam guardadas.`}</p>`}<//>`}</div></div>`;
}
// A versão nova já foi baixada. O programa fecha, instala e abre de novo sozinho.
async function atualizar() {
  await api('/atualizacao/instalar', {}); recado('Atualizando. O programa fecha e abre de novo sozinho.');
}

const lugar = document.getElementById('app');
ligarAtalhos();
lugar.textContent = ''; // tira o "Abrindo..."
render(html`<${Principal} />`, lugar);
