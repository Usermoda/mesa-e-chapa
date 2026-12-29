// =====================================================================
// MANUAL: à esquerda os assuntos, à direita o passo a passo com fotos.
// Os textos ficam em telas/manual/assuntos.js e as fotos em telas/manual/fotos.
// O assunto aberto fica no endereço (#manual/receber), então o botão
// "voltar" do celular funciona e dá para mandar o link para alguém.
// =====================================================================
import { html, useState, useEffect, useRef, useApp, pode, semAcento } from '/base.js';
import { Icone } from '/icones.js';
import { ASSUNTOS, GRUPOS } from '/manual/assuntos.js';

const ESTILO = `
.manual { height: 100%; display: grid; grid-template-columns: 18rem minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); }
.manual-lista { background: #FFF; border-right: 1px solid var(--fio); } .manual-lista .tela-meio { padding: 0 .6rem .8rem; display: flex; flex-direction: column; gap: .15rem; }
.manual-lista h2 { font-size: .85rem; color: var(--suave); font-weight: 650; letter-spacing: 0; padding: .8rem .6rem .25rem; }
.manual-assunto { font: inherit; font-weight: 600; color: var(--texto); background: none; border: 0; border-radius: 10px; flex: none; min-height: 2.9rem; padding: .3rem .6rem; display: flex; align-items: center; gap: .7rem; text-align: left; line-height: 1.15; cursor: pointer; }
.manual-assunto .icone { color: var(--suave); } .manual-assunto:hover { background: var(--fundo); }
.manual-assunto[aria-current] { background: var(--cor-clara); color: var(--cor-escura); font-weight: 750; } .manual-assunto[aria-current] .icone { color: var(--cor); }
.manual-corpo > .tela-meio { display: flex; flex-direction: column; gap: 1.1rem; } .manual-corpo > .tela-meio > * { flex: none; width: 100%; max-width: 62rem; }
.manual-parte { display: flex; flex-direction: column; gap: .9rem; padding: 1.2rem; }
.manual-parte.celular { display: grid; grid-template-columns: minmax(0, 17rem) minmax(0, 1fr); gap: .9rem 1.6rem; align-items: start; grid-template-rows: auto auto 1fr; } .manual-parte.celular > .manual-foto { grid-row: 1 / 4; }
.manual-foto { font: inherit; padding: 0; border: 1px solid var(--linha); border-radius: 12px; overflow: hidden; background: var(--fundo); cursor: zoom-in; display: block; width: 100%; } .manual-foto img { display: block; width: 100%; height: auto; }
.manual-video { width: 100%; aspect-ratio: 16 / 9; border-radius: 12px; background: #12201A; display: block; }
.manual-passos { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: .75rem; font-size: 1.1rem; line-height: 1.45; counter-reset: passo; }
.manual-passos li { display: flex; gap: .8rem; align-items: flex-start; }
.manual-passos li::before { counter-increment: passo; content: counter(passo); flex: none; width: 1.9rem; height: 1.9rem; border-radius: 50%; background: var(--amarelo); color: #17211C; font-weight: 800; display: grid; place-items: center; line-height: 1; }
.manual-dica { display: flex; gap: .7rem; align-items: flex-start; background: var(--cor-clara); color: var(--cor-escura); border-radius: var(--raio); padding: .75rem 1rem; font-weight: 600; }
.manual-grande { width: calc(100vw - 1.2rem); max-width: 90rem; } .manual-grande img { display: block; max-width: 100%; max-height: calc(100dvh - 6.5rem); margin: auto; }
.manual-voltar { display: none; }
@media (max-width: 860px) {
  .manual { grid-template-columns: minmax(0, 1fr); } .manual.aberto > .manual-lista, .manual.fechado > .manual-corpo { display: none; }
  .manual-lista { border-right: 0; } .manual-assunto { min-height: 3.2rem; } .manual.fechado .manual-assunto[aria-current] { background: none; color: inherit; font-weight: 600; }
  .manual-voltar { display: inline-flex; } .manual-corpo > .tela-topo > * { flex: 1 0 100%; } .manual-parte { padding: .9rem; } .manual-parte.celular { grid-template-columns: minmax(0, 1fr); } .manual-parte.celular > .manual-foto { grid-row: auto; max-width: 17rem; margin: auto; }
}`;

// "Toque em **Receber**" vira texto com o nome do botão em negrito
const negrito = (t) => t.split('**').map((p, i) => (i % 2 ? html`<b key=${i}>${p}</b>` : p));
const tudo = (a) => semAcento([a.nome, a.resumo, a.busca, ...a.partes.flatMap((p) => [p.titulo, ...p.passos, ...(p.teclas || []).flat(), p.dica || ''])].join(' '));

export function Manual() {
  const { eu, ir } = useApp();
  const [texto, mudar] = useState('');
  const [foto, ampliar] = useState(null);
  const corpo = useRef();
  const ler = () => location.hash.slice(1).split('/')[1] || '';
  const [pedido, mudarPedido] = useState(ler);
  useEffect(() => { const h = () => mudarPedido(ler()); window.addEventListener('hashchange', h); return () => window.removeEventListener('hashchange', h); }, []);

  const meus = ASSUNTOS.filter((a) => pode(eu, a.papel)); // cada pessoa vê o que ela pode fazer
  const palavras = semAcento(texto.trim()).split(/\s+/).filter(Boolean);
  const achados = palavras.length ? meus.filter((a) => { const t = tudo(a); return palavras.every((p) => t.includes(p)); }) : meus;
  const atual = meus.find((a) => a.id === pedido) || meus[0];
  useEffect(() => { corpo.current?.scrollTo(0, 0); }, [atual.id]);

  return html`<div class=${'manual ' + (pedido ? 'aberto' : 'fechado')}><style>${ESTILO}</style>
    <nav class="tela manual-lista" aria-label="Assuntos do manual">
      <div class="tela-topo"><h1>Manual</h1><div class="campo procurar" style="flex:1 0 100%"><${Icone} nome="busca" /><input type="search" aria-label="Procurar no manual" placeholder="O que você quer fazer?" autocomplete="off" value=${texto} onInput=${(e) => mudar(e.target.value)} /></div></div>
      <div class="tela-meio">${!achados.length && html`<p class="centro suave">Nada encontrado. Tente uma palavra só, como "troco".</p>`}
        ${GRUPOS.map((g) => { const lista = achados.filter((a) => a.grupo === g); return lista.length > 0 && html`<h2 key=${g}>${g}</h2>${lista.map((a) => html`<button key=${a.id} type="button" class="manual-assunto" aria-current=${a.id === atual.id ? 'page' : undefined} onClick=${() => ir('manual/' + a.id)}><${Icone} nome=${a.icone} />${a.nome}</button>`)}`; })}</div>
      ${!noAplicativo && html`<div class="tela-pe coluna" style="gap:.5rem"><${Baixar} arquivo="manual.pdf" nome="Manual do Mesa e Chapa.pdf">Baixar o manual<//><${Baixar} arquivo="video.mp4" nome="Video do Mesa e Chapa.mp4">Baixar o vídeo<//></div>`}</nav>
    <section class="tela manual-corpo" aria-label=${atual.nome}>
      <div class="tela-topo"><div class="linha cresce"><button type="button" class="botao claro redondo manual-voltar" aria-label="Voltar aos assuntos" onClick=${() => ir('manual')}><${Icone} nome="voltar" /></button><h1>${atual.nome}</h1></div>
        ${atual.tela && html`<button type="button" class="botao" onClick=${() => ir(atual.tela)}>Abrir esta tela<${Icone} nome="avancar" t="1.15" /></button>`}</div>
      <div class="tela-meio" ref=${corpo}><p style="font-size:1.1rem">${atual.resumo}</p>
        ${atual.partes.map((p) => html`<article key=${atual.id + p.titulo} class=${'cartao manual-parte' + (p.celular ? ' celular' : '')}>
          ${p.celular && html`<${Foto} p=${p} ampliar=${ampliar} />`}<h2>${p.titulo}</h2>${!p.celular && p.foto && html`<${Foto} p=${p} ampliar=${ampliar} />`}
          ${p.video ? html`<video class="manual-video" aria-label="Vídeo do programa" src="/manual/video.mp4" poster="/manual/video.webp" controls preload="none"></video>` : p.teclas ? html`<dl class="atalhos">${p.teclas.map(([t, faz]) => html`<div key=${t}><dt><kbd>${t}</kbd></dt><dd>${faz}</dd></div>`)}</dl>` : html`<ol class="manual-passos">${p.passos.map((t, i) => html`<li key=${i}><span>${negrito(t)}</span></li>`)}</ol>`}
          ${p.dica && html`<div class="manual-dica"><${Icone} nome="info" /><span>${negrito(p.dica)}</span></div>`}</article>`)}</div></section>
    ${foto && html`<${Grande} p=${foto} fechar=${() => ampliar(null)} />`}</div>`;
}

// O aplicativo Android não baixa arquivos: nele os botões não aparecem
const noAplicativo = !!window.TelasAndroid;
const Baixar = ({ arquivo, nome, children }) => html`<a class="botao claro largo" href=${'/manual/' + arquivo} download=${nome}><${Icone} nome="baixar" t="1.15" />${children}</a>`;

const endereco = (p) => `/manual/fotos/${p.foto}.webp`;
const Foto = ({ p, ampliar }) => html`<button type="button" class="manual-foto" aria-label=${'Aumentar a foto: ' + p.titulo} onClick=${() => ampliar(p)}><img src=${endereco(p)} alt="" loading="lazy" /></button>`;

// A foto na tela inteira, para quem enxerga pouco. Fecha com Esc ou tocando nela.
function Grande({ p, fechar }) {
  const ref = useRef();
  useEffect(() => { const d = ref.current; d.showModal(); return () => d.close(); }, []);
  return html`<dialog ref=${ref} class="manual-grande" aria-label=${p.titulo} onCancel=${(e) => { e.preventDefault(); fechar(); }}>
    <div class="janela-topo linha entre"><h2>${p.titulo}</h2><button type="button" class="botao claro" aria-label="Fechar" onClick=${fechar}><${Icone} nome="fechar" /></button></div>
    <img src=${endereco(p)} alt="" onClick=${fechar} /></dialog>`;
}
