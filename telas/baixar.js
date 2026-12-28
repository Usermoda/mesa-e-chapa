// =====================================================================
// COLOCAR NO CELULAR: é a página que o QR Code abre.
// 1) baixa o aplicativo Android direto deste computador, sem internet;
// 2) abre o aplicativo já vinculado a este computador.
// Quem não quiser instalar pode usar pelo navegador.
// =====================================================================
import { html, render, api } from '/base.js';

const android = /Android/i.test(navigator.userAgent);
// "mesaechapa://" é um endereço que só o nosso aplicativo entende
const vincular = 'mesaechapa://vincular?endereco=' + encodeURIComponent(location.origin);

function Pagina({ config, apk }) {
  const comApp = apk && android;
  return html`<div class="linha"><img src="/icones/192.png" alt="" width="64" height="64" /><div><h1>${config.nome_programa}</h1><p class="suave">${config.nome_restaurante}</p></div></div>
    ${comApp && html`<section class="cartao coluna"><h2>1. Baixe o aplicativo</h2>
      <a class="botao grande" href="/baixar/Mesa-e-Chapa.apk" download="Mesa-e-Chapa.apk">Baixar no celular</a>
      <p>Se o celular avisar que o arquivo pode ser perigoso, é porque ele não veio da Play Store. Toque em <b>Fazer o download mesmo assim</b>, abra o arquivo e permita a instalação.</p></section>
    <section class="cartao coluna"><h2>2. Abra já vinculado</h2><p>Depois de instalar, volte aqui e toque no botão. O aplicativo se liga sozinho a este restaurante.</p>
      <a class="botao grande claro" href=${vincular}>Já instalei, abrir agora</a></section>`}
    ${apk && !android && html`<p class="aviso">O aplicativo é para celulares Android. Neste aparelho, use pelo navegador.</p>`}
    <section class="cartao coluna"><h2>${comApp ? 'Ou use direto no navegador' : 'Use pelo navegador'}</h2><p>Funciona do mesmo jeito para fazer pedidos. Ao abrir, mostramos como deixar o ícone na tela inicial.</p>
      <a class=${'botao grande' + (comApp ? ' claro' : '')} href="/">Usar no navegador</a></section>`;
}
const lugar = document.getElementById('conteudo');
let tela;
try { tela = html`<${Pagina} ...${await api('/inicio')} />`; } catch (e) { tela = html`<p class="aviso erro">${e.message}</p>`; }
lugar.textContent = '';
render(tela, lugar);
