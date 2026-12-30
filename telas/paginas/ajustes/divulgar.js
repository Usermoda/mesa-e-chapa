// AJUSTES > CARDÁPIO ONLINE > DIVULGAR: o cartaz com o código, para imprimir, a mensagem com o link, para o WhatsApp, e o cardápio em PDF
import { html, useState, useEffect, render, api, recado, hoje, sobreCor, Acao, Campo, Janela } from '/base.js';
import { Icone } from '/icones.js';

const CHAMADA = 'Peça pelo celular'; // o que aparece quando a pessoa não escreveu nada
const mensagemPadrao = (nome) => `Olá! Agora você pode fazer o seu pedido no ${nome} pelo celular. Veja o cardápio e escolha por aqui:`;

// O cartaz é medido em "m" (milímetros da folha). Na prévia, cada "m" é menor, e o desenho sai igual.
const ESTILO = `
.div-botao { flex-basis: 14rem; }
.cartaz { --m: 1mm; width: calc(210 * var(--m)); height: calc(296 * var(--m)); box-sizing: border-box; background: #FFF; color: #111; display: flex; flex-direction: column; align-items: center; justify-content: space-between; text-align: center; overflow: hidden; line-height: 1.15; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
.cartaz-nome { width: 100%; box-sizing: border-box; padding: calc(14 * var(--m)) calc(12 * var(--m)); font-weight: 800; font-size: calc(17 * var(--m)); overflow-wrap: anywhere; } .cartaz-nome.longo { font-size: calc(11 * var(--m)); }
.cartaz-chamada { padding: 0 calc(12 * var(--m)); font-weight: 800; font-size: calc(15 * var(--m)); overflow-wrap: anywhere; }
.cartaz img { width: calc(120 * var(--m)); height: calc(120 * var(--m)); }
.cartaz-como { font-size: calc(8 * var(--m)); padding: 0 calc(12 * var(--m)); } .cartaz-link { font-size: calc(6.5 * var(--m)); font-weight: 700; padding: 0 calc(12 * var(--m)) calc(14 * var(--m)); overflow-wrap: anywhere; }
.cartaz-previa { --m: calc(min(15rem, 60vw) / 210); border: 1px solid var(--fio); margin: 0 auto; flex: none; }
.cartaz-folha { display: none; }`;
// Na hora de imprimir some tudo, menos o cartaz. Só vale com a janela do cartaz aberta.
const FOLHA = `@page { size: A4 portrait; margin: 0; }
@media print { html, body { height: auto !important; overflow: visible !important; background: #FFF !important; } body > *:not(.cartaz-folha) { display: none !important; } .cartaz-folha { display: block; } }`;

const Cartaz = ({ nome, cor, chamada, dados, previa }) => html`<div class=${'cartaz' + (previa ? ' cartaz-previa' : '')} role=${previa && 'img'} aria-label=${previa && 'Como o cartaz vai sair'}>
  <div class=${'cartaz-nome' + (nome.length > 24 ? ' longo' : '')} style=${`background:${cor};color:${sobreCor(cor)}`}>${nome}</div>
  <div class="cartaz-chamada">${chamada}</div><img src=${dados.qr_cartaz} alt="" />
  <div class="cartaz-como">Aponte a câmera do celular para o código</div><div class="cartaz-link">${dados.endereco.replace('https://', '')}</div></div>`;

function JanelaCartaz({ fechar, ...cartaz }) {
  // A folha fica fora da tela do programa, direto no corpo da página, para nada dela atrapalhar a impressão
  useEffect(() => {
    const folha = document.createElement('div'); folha.className = 'cartaz-folha'; document.body.append(folha);
    render(html`<style>${FOLHA}</style><${Cartaz} ...${cartaz} />`, folha);
    return () => { render(null, folha); folha.remove(); };
  }, []);
  return html`<${Janela} titulo="Cartaz para imprimir" fechar=${fechar} pe=${window.ImpressoraAndroid
      ? html`<p class="suave">O aplicativo do celular não imprime em folha A4. Abra esta tela no computador.</p>`
      : html`<button type="button" class="botao grande largo" onClick=${() => window.print()}><${Icone} nome="impressora" t="1.1" />Imprimir</button>`}>
    <${Cartaz} ...${cartaz} previa=${true} /><p class="suave" style="text-align:center">Folha A4. Coloque na parede, no balcão ou na vitrine.</p><//>`;
}

export function Divulgar({ a, dados, copiar }) {
  const [aberto, abrir] = useState(false), nome = a.cfg.nome_restaurante;
  const chamada = a.valor('online_chamada'), mensagem = a.valor('online_mensagem') || mensagemPadrao(nome);
  if (!dados.endereco) return html`<div class="cartao coluna"><h3>Divulgar o cardápio</h3>
    <p>Aqui aparecem o código para imprimir e a mensagem para o WhatsApp. Falta ligar o <b>endereço para os clientes</b>: sem ele, o link só abriria dentro do restaurante.</p></div>`;
  const pronta = mensagem.includes(dados.endereco) ? mensagem : `${mensagem.trim()}\n${dados.endereco}`;
  return html`<div class="cartao coluna"><style>${ESTILO}</style><h3>Divulgar o cardápio</h3>
    ${!dados.ligado && html`<p class="aviso">O cardápio está desligado. Ligue antes de divulgar.</p>`}
    <${Campo} nome="Chamada do cartaz" maxlength="60" placeholder=${CHAMADA} valor=${chamada} mudar=${(v) => a.mudar('online_chamada', v)} />
    <div class="linha quebra"><button type="button" class="botao claro cresce div-botao" onClick=${() => abrir(true)}><${Icone} nome="impressora" t="1.05" />Cartaz em folha A4</button>
      <${Acao} classe="claro cresce div-botao" fazer=${async () => { await api('/cardapio-online/imprimir', { chamada }); recado('Imprimindo o código'); }}><${Icone} nome="impressora" t="1.05" />Na impressora do caixa<//></div>
    <label class="campo">Mensagem para o WhatsApp<textarea rows="4" maxlength="600" value=${mensagem} onInput=${(e) => a.mudar('online_mensagem', e.target.value)}></textarea><small>O link do cardápio entra sozinho no fim. Se mudar o texto, salve para usar de novo.</small></label>
    <div class="linha quebra"><button type="button" class="botao claro cresce div-botao" onClick=${() => copiar(pronta)}><${Icone} nome="copia" t="1.05" />Copiar a mensagem</button>
      <a class="botao cresce div-botao" href=${'https://wa.me/?text=' + encodeURIComponent(pronta)} target="_blank" rel="noopener"><${Icone} nome="celular" t="1.05" />Abrir no WhatsApp</a></div>
    <p class="suave">No WhatsApp, escolha para quem mandar. Também dá para colar a mensagem no Instagram.</p>
    ${aberto && html`<${JanelaCartaz} nome=${nome} cor=${a.cfg.cor} chamada=${chamada.trim() || CHAMADA} dados=${dados} fechar=${() => abrir(false)} />`}</div>`;
}

// ---------- Cardápio em PDF ----------
// O servidor monta na hora com o que está disponível. Não depende do endereço dos clientes.
async function baixarPdf(nome) {
  const r = await fetch('/api/cardapio-online/pdf').catch(() => { throw new Error('Sem conexão com o computador principal.'); });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).erro || 'Não consegui fazer o PDF. Tente de novo.');
  const link = document.createElement('a'); link.href = URL.createObjectURL(await r.blob()); link.download = `Cardapio ${nome.replace(/[\\/:*?"<>|]/g, ' ').trim()} ${hoje().split('-').reverse().join('-')}.pdf`;
  document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(link.href), 60_000); recado('Cardápio em PDF pronto');
}
export const CardapioPdf = ({ nome }) => html`<div class="cartao coluna"><h3>Cardápio em PDF</h3>
  <p>Um arquivo com o que está disponível agora: nome, foto, descrição e preço. O que está em falta ou escondido não entra.</p>
  ${window.TelasAndroid ? html`<p class="suave">O aplicativo do celular não baixa arquivos. Abra esta tela no computador ou no navegador.</p>`
    : html`<${Acao} classe="largo" fazer=${() => baixarPdf(nome)}><${Icone} nome="baixar" t="1.1" />Baixar o cardápio em PDF<//>`}
  <p class="suave">No WhatsApp, anexe como documento. Se mudar um preço ou faltar um produto, baixe de novo.</p></div>`;
