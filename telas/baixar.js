// =====================================================================
// COLOCAR NO CELULAR: é a página que o QR Code abre.
// 1) baixa o aplicativo Android direto deste computador, sem internet;
// 2) abre o aplicativo já vinculado a este computador.
// Quem não quiser instalar pode usar pelo navegador.
// =====================================================================
import { html, render, api } from '/base.js';
import { Icone } from '/icones.js';

const android = /Android/i.test(navigator.userAgent);
// "mesaechapa://" é um endereço que só o nosso aplicativo entende
const vincular = 'mesaechapa://vincular?endereco=' + encodeURIComponent(location.origin);

const ESTILO = `
.baixar-dentro { width: 100%; max-width: 60rem; margin: 0 auto; }
.baixar-marca { display: flex; align-items: center; gap: .8rem; overflow-wrap: anywhere; } .baixar-marca img { border-radius: 12px; flex: none; }
.baixar-cartoes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr)); gap: .9rem; align-items: start; }
.baixar-passos { margin: 0; padding-left: 1.4rem; display: grid; gap: .6rem; }
.baixar-botoes { display: flex; flex-wrap: wrap; gap: .6rem; justify-content: center; } .baixar-botoes .botao { flex: 1 1 17rem; max-width: 26rem; }`;

// Os botões ficam no pé da tela, sempre à vista. Só a explicação rola.
function Pagina({ config, apk }) {
  const comApp = apk && android;
  return html`<style>${ESTILO}</style>
    <div class="tela-topo"><div class="baixar-dentro baixar-marca"><img src="/icones/192.png" alt="" width="52" height="52" /><div class="cresce"><h1>${config.nome_programa}</h1><p class="suave">${config.nome_restaurante}</p></div></div></div>
    <div class="tela-meio"><div class="baixar-dentro baixar-cartoes">
      ${comApp && html`<section class="cartao coluna"><h2>Como instalar o aplicativo</h2><ol class="baixar-passos"><li>Toque em <b>Baixar no celular</b>.</li>
        <li>Se o celular avisar que o arquivo pode ser perigoso, é porque ele não veio da Play Store. Toque em <b>Fazer o download mesmo assim</b>.</li><li>Abra o arquivo e permita a instalação.</li><li>Volte aqui e toque no segundo botão. O aplicativo se liga sozinho a este restaurante.</li></ol></section>`}
      ${apk && !android && html`<p class="aviso">O aplicativo é para celulares Android. Neste aparelho, use pelo navegador.</p>`}
      <section class="cartao coluna"><h2>${comApp ? 'Não quer instalar?' : 'Use pelo navegador'}</h2><p>${comApp ? 'O navegador funciona' : 'Funciona'} do mesmo jeito para fazer pedidos. Ao abrir, mostramos como deixar o ícone na tela inicial.</p>
        ${comApp && html`<a class="botao claro" href="/">Usar no navegador</a>`}</section></div></div>
    <div class="tela-pe"><div class="baixar-dentro baixar-botoes">${comApp
      ? html`<a class="botao grande" href="/baixar/Mesa-e-Chapa.apk" download="Mesa-e-Chapa.apk"><${Icone} nome="baixar" />Baixar no celular</a><a class="botao grande claro" href=${vincular}>Já instalei, abrir agora</a>`
      : html`<a class="botao grande" href="/">Usar no navegador</a>`}</div></div>`;
}
const lugar = document.getElementById('conteudo');
let tela;
try { tela = html`<${Pagina} ...${await api('/inicio')} />`; } catch (e) { tela = html`<div class="tela-meio"><p class="aviso erro">${e.message}</p></div>`; }
lugar.textContent = '';
render(tela, lugar);
