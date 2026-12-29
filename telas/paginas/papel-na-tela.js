// =====================================================================
// O PAPEL DA IMPRESSORA NA TELA
// Desenha a nota igual ao que sai na impressora. Usa as regras de /papel.js, as mesmas do servidor.
//   <${VerNota} vendaId=${7} fechar=${...} />        janela: ver, imprimir ou fechar
//   <${BotaoNota} vendaId=${7} nome="Imprimir" />   botão que mostra a nota antes, ou imprime direto (Ajustes > Caixa)
//   <${Nota} vendaId=${7} />                         só o papel, para pôr dentro de outra janela
//   <${BotoesNota} vendaId=${7} fechar=${...} />     "Imprimir" (Enter) e "Não imprimir" (Esc)
// =====================================================================
import { html, useEffect, useRef, useState, api, recado, useApp, useDados, Acao, Espera, Janela } from '/base.js';
import { Icone } from '/icones.js';
import '/papel.js';

const Papel = window.Papel, LADO = { e: 'left', c: 'center', d: 'right' };

// --mm é o tamanho de um milímetro na tela. O papel diminui sozinho quando a área é estreita.
export const ESTILO_PAPEL = `
@font-face { font-family: Papel; font-weight: 400; src: url(/lib/papel-400.woff2) format('woff2'); } @font-face { font-family: Papel; font-weight: 700; src: url(/lib/papel-700.woff2) format('woff2'); }
.papel-area { container: rolo / inline-size; }
.mi-papel { --mm: 4px; width: calc(var(--mm) * var(--larg)); margin: 0 auto; background: #FFF; color: #111; box-sizing: border-box; padding: calc(var(--mm) * 4) calc(var(--mm) * var(--margem)) calc(var(--mm) * 8); font-family: Papel, monospace; box-shadow: 0 2px 4px rgba(16,32,24,.10), 0 14px 34px rgba(16,32,24,.16); }
@supports (width: 1cqw) { .mi-papel { --mm: min(4.9px, calc(100cqw / 80)); } }
.mi-linha { display: block; overflow: hidden; } .mi-linha > span { display: block; white-space: pre; transform-origin: 0 0; } .mi-desenho { display: block; padding: calc(var(--mm) * 1) 0; } .mi-desenho svg { display: inline-block; vertical-align: top; }
`;

// Uma linha do papel. As medidas vêm em milímetros e a tela multiplica pelo tamanho de um milímetro nela
const mm = (n) => `calc(var(--mm) * ${n.toFixed(3)})`;
export function Linha({ l, largura }) {
  if (l.desenho) { const larg = Papel.larguraMm(l); return html`<span class="mi-desenho" style=${`text-align:${LADO[l.pos]}`}><svg aria-hidden="true" viewBox=${`0 0 ${l.desenho.l} ${l.desenho.a}`} shape-rendering="crispEdges" style=${`width:${mm(larg)};height:${mm(larg * l.desenho.a / l.desenho.l)}`}><path d=${Papel.caminho(l.desenho)} /></svg></span>`; }
  const m = Papel.medidas(l, largura);
  return html`<span class="mi-linha" style=${`height:${mm(m.alto)};text-align:${LADO[l.pos]};font-weight:${l.negrito ? 700 : 400};${l.fundo ? 'background:#111;color:#FFF' : ''}`}><span style=${`font-size:${mm(m.letra)};line-height:${mm(m.linha)};height:${mm(m.linha)};transform:scaleY(${m.estica})`}>${l.x}</span></span>`;
}

export function Nota({ vendaId }) {
  const { dados, erro } = useDados(`/vendas/${vendaId}/nota`);
  if (!dados) return html`<${Espera} erro=${erro} />`;
  return html`<style>${ESTILO_PAPEL}</style><div class="papel-area" role="img" aria-label="Nota como vai sair no papel" style="background:#DDE4E0;border-radius:var(--raio);padding:.8rem .5rem">
    <div class="mi-papel" style=${`--larg:${dados.largura};--margem:${dados.largura === 58 ? 6 : 5}`}>${Papel.diagramar(dados.linhas, dados.largura).map((l) => html`<${Linha} l=${l} largura=${dados.largura} />`)}</div></div>`;
}

async function imprimir(vendaId) { await api(`/vendas/${vendaId}/imprimir`, {}); recado('A nota foi para a impressora.'); }

// O botão Imprimir já nasce escolhido: Enter imprime. O Esc fecha a janela, sem imprimir.
export function BotoesNota({ vendaId, fechar }) {
  const pe = useRef(), abriu = useRef(Date.now());
  useEffect(() => { pe.current.querySelector('.botao').focus(); }, []);
  // Quem segura o Enter ao receber ou aperta duas vezes sem querer, não imprime sem ver
  const segurando = (e) => { if (e.key === 'Enter' && (e.repeat || Date.now() - abriu.current < 400)) e.preventDefault(); };
  return html`<div ref=${pe} class="coluna" style="gap:.5rem" onKeyDown=${segurando}>
    <${Acao} classe="grande largo" fazer=${async () => { await imprimir(vendaId); fechar(); }}><${Icone} nome="impressora" t="1.15" />Imprimir<//>
    <button type="button" class="botao claro largo" onClick=${fechar}>Não imprimir</button></div>`;
}

export const VerNota = ({ vendaId, fechar }) => html`<${Janela} titulo="Conferir a nota" fechar=${fechar} pe=${html`<${BotoesNota} vendaId=${vendaId} fechar=${fechar} />`}><${Nota} vendaId=${vendaId} /><//>`;

export function BotaoNota({ vendaId, nome, tecla }) {
  const { config } = useApp(), [vendo, ver] = useState(false);
  return html`<${Acao} classe="claro" data-tecla=${tecla} fazer=${async () => { if (config.ver_nota === '1') ver(true); else await imprimir(vendaId); }}><${Icone} nome="impressora" t="1.15" />${nome}<//>
    ${vendo && html`<${VerNota} vendaId=${vendaId} fechar=${() => ver(false)} />`}`;
}
