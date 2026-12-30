// =====================================================================
// ATALHOS DE TECLADO
// Um lugar só cuida de todas as telas. Para dar um atalho a um botão, basta escrever nele:
//     <button data-tecla="Alt+L">Limpar</button>
// A tecla aparece escrita no próprio botão (veja [data-tecla] em base.css) e na janela "Atalhos".
//
// Valem em qualquer tela, sem escrever nada:
//   F10     aperta o botão principal, o grande que fica embaixo
//   Enter   dentro de uma janela, aperta o botão principal dela (ou vai para o próximo campo)
//   Setas   andam entre os botões, os produtos, as mesas...
//   Letras  fora de um campo, começam a escrever na busca da tela
// =====================================================================
import { html, useState, Janela } from '/base.js';

const DIGITAR = 'input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]):not([type=color]), textarea, select';
const UMA_LINHA = ['text', 'search', 'tel', 'password']; // campos em que as setas para cima e para baixo estão livres
const visivel = (el) => el.getClientRects().length > 0;
const janelaAberta = () => [...document.querySelectorAll('dialog[open]')].at(-1);
const visiveis = (onde, seletor) => [...onde.querySelectorAll(seletor)].filter((el) => !el.disabled && visivel(el));

// O botão grande da janela ou da tela
function principal(janela, semPerigo) {
  const grande = `.botao.grande:not(.claro)${semPerigo ? ':not(.perigo)' : ''}`;
  if (janela) return visiveis(janela, grande)[0];
  return visiveis(document, `.tela-pe ${grande}`)[0] || visiveis(document, grande)[0];
}

// "Alt+L", "F10", "Enter", "3"... No Alt vale a posição da tecla, porque o símbolo muda entre teclados
function nomeDaTecla(e) {
  const tecla = e.altKey && /^(Key|Digit)/.test(e.code) ? e.code.replace(/^(Key|Digit)/, '') : e.key === 'Escape' ? 'Esc' : e.key;
  return (e.altKey ? 'Alt+' : '') + (tecla.length === 1 ? tecla.toUpperCase() : tecla);
}

// Vai para o botão mais perto naquela direção
function andar(direcao, janela) {
  const onde = janela || document.querySelector('.palco') || document.getElementById('app'), todos = visiveis(onde, 'button:not([tabindex="-1"]), a[href], input, select');
  const aqui = document.activeElement;
  if (!todos.includes(aqui)) { const primeiro = visiveis(onde, '.cardapio-item, .caixa-cartao, .garcom-mesa, .clientes-cartao')[0] || todos[0]; primeiro?.focus(); return !!primeiro; }
  const a = aqui.getBoundingClientRect(), deitado = direcao === 'ArrowLeft' || direcao === 'ArrowRight';
  let melhor = null, menor = Infinity;
  for (const el of todos) {
    if (el === aqui) continue;
    const b = el.getBoundingClientRect();
    const frente = { ArrowDown: b.top - a.bottom, ArrowUp: a.top - b.bottom, ArrowRight: b.left - a.right, ArrowLeft: a.left - b.right }[direcao];
    if (frente < -4) continue;
    const lado = deitado ? Math.max(0, b.top - a.bottom, a.top - b.bottom) : Math.max(0, b.left - a.right, a.left - b.right);
    if (deitado && lado > 0) continue; // para os lados, só na mesma linha
    const distancia = Math.max(0, frente) + lado * 3;
    if (distancia < menor) { menor = distancia; melhor = el; }
  }
  melhor?.focus();
  return !!melhor;
}

let ultimoEnter = 0, ultimaJanela = null;
function apertou(e) {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.isComposing) return;
  const janela = janelaAberta(), alvo = e.target, tecla = nomeDaTecla(e), digitando = alvo.matches?.(DIGITAR);
  const clicar = (el) => { e.preventDefault(); if (!e.repeat) el.click(); };

  // 1. Atalhos escritos nos botões. Com uma janela aberta, só valem os dela.
  // Letra ou número sozinho não vale enquanto a pessoa escreve; aí vale com Alt (Alt+2 no lugar de 2).
  const sozinha = tecla.length === 1;
  if (!(sozinha && digitando) && !(tecla === 'Esc' && (janela || alvo.value))) {
    const botoes = visiveis(janela || document, '[data-tecla]');
    const b = botoes.find((x) => x.dataset.tecla === tecla) || (janela && botoes.find((x) => 'Alt+' + x.dataset.tecla === tecla));
    if (b) return clicar(b);
  }
  if (/^F\d+$/.test(tecla) && (tecla === 'F10' || (tecla === 'F5' && document.querySelector('.palco')))) { // F5 não pode recarregar a página no meio de um pedido
    e.preventDefault(); const b = tecla === 'F10' && principal(janela); if (b && !e.repeat) b.click(); return;
  }
  if (e.altKey) return;

  // 2. Enter numa janela (campo dentro de um <form> já tem o Enter dele). Apertado duas vezes sem querer não pula a tela do troco
  if (tecla === 'Enter' && janela && alvo.matches('.botao.grande')) {
    if (e.repeat || (janela === ultimaJanela && Date.now() - ultimoEnter < 400)) e.preventDefault(); else { ultimoEnter = Date.now(); ultimaJanela = janela; }
    return;
  }
  if (tecla === 'Enter' && janela && !alvo.form && !alvo.matches('button, a, textarea, select, [type=search], [type=checkbox], [type=radio]')) {
    e.preventDefault();
    if (e.repeat || (janela === ultimaJanela && Date.now() - ultimoEnter < 400)) return;
    const b = principal(janela, !digitando); ultimoEnter = Date.now(); ultimaJanela = janela;
    if (b) return b.click();
    const campos = visiveis(janela, DIGITAR), proximo = digitando && campos[campos.indexOf(alvo) + 1];
    return proximo && proximo.focus();
  }

  // 3. Setas
  if (tecla.startsWith('Arrow')) {
    const emPe = tecla === 'ArrowUp' || tecla === 'ArrowDown';
    if (!digitando ? !alvo.matches?.('[type=radio], [type=range]') : emPe && UMA_LINHA.includes(alvo.type)) if (andar(tecla, janela)) e.preventDefault();
    return;
  }

  // 4. Começou a escrever fora de um campo: vai para a busca (a letra já entra nela)
  if (sozinha && tecla !== ' ' && !digitando && !janela) visiveis(document, '.palco .procurar input')[0]?.focus();
}

// Mostrar ou esconder as teclas escritas nos botões. A escolha fica neste computador.
const mostrarTeclas = (sim) => { document.documentElement.dataset.teclas = sim ? 'sim' : 'nao'; try { localStorage.setItem('teclas', sim ? 'sim' : 'nao'); } catch { /* sem lugar para guardar */ } };
export function ligarAtalhos() {
  let sim = true; try { sim = localStorage.getItem('teclas') !== 'nao'; } catch { /* mostra */ }
  document.documentElement.dataset.teclas = sim ? 'sim' : 'nao';
  window.addEventListener('keydown', apertou);
}

// ---------- Janela com a lista de atalhos da tela aberta ----------
const nomeDe = (el) => el.getAttribute('aria-label') || [...el.childNodes].filter((n) => !n.classList?.contains('bolha')).map((n) => n.textContent.trim()).filter(Boolean).join(' ');
export const lerAtalhos = () => { const ler = (seletor) => [...new Map(visiveis(document, seletor).map((b) => [b.dataset.tecla, nomeDe(b)]))]; return { menu: ler('.lado [data-tecla]'), tela: ler('.palco [data-tecla]') }; };
export function JanelaAtalhos({ lista, fechar }) {
  const [sim, mudar] = useState(document.documentElement.dataset.teclas !== 'nao');
  const grupo = (titulo, itens) => itens.length > 0 && html`<section><h3>${titulo}</h3><dl class="atalhos">${itens.map(([t, nome]) => html`<div key=${t}><dt><kbd>${t}</kbd></dt><dd>${nome}</dd></div>`)}</dl></section>`;
  return html`<${Janela} titulo="Atalhos do teclado" largura="46rem" fechar=${fechar} pe=${html`<button type="button" class="botao claro largo" aria-pressed=${sim} onClick=${() => { mostrarTeclas(!sim); mudar(!sim); }}>${sim ? 'Esconder as teclas dos botões' : 'Mostrar as teclas nos botões'}</button>`}>
    ${grupo('Nesta tela', lista.tela)}
    ${grupo('Em qualquer tela', [['F10', 'Botão principal: receber, enviar...'], ['Enter', 'Confirmar a janela aberta'], ['Esc', 'Fechar a janela'], ['↑ ↓ ← →', 'Andar entre os botões'], ['Letras', 'Procurar, sem precisar clicar na busca']])}
    ${grupo('Trocar de tela', lista.menu)}<//>`;
}
