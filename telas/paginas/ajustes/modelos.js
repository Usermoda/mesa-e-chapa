// AJUSTES > MODELOS DE IMPRESSÃO: o que sai em cada papel, onde e de que tamanho.
// As regras do papel (partes, tamanhos, quebra de linha) ficam em /papel.js, o mesmo arquivo
// que o servidor usa para imprimir. Por isso a prévia desta tela é igual ao papel.
import { html, useEffect, useRef, useState, useApp, api, recado, Acao, Campo } from '/base.js';
import { Icone } from '/icones.js';
import { Parte, logoParaPapel } from '/paginas/ajustes/comum.js';
import { acompanharTeste } from '/paginas/ajustes/impressoras.js';
import '/papel.js';

const { NOMES, TAMANHOS } = window.Papel, Papel = window.Papel;
const PAPEIS = { balcao: ['Balcão', 'Cupom do cliente, na impressora do caixa.'], cozinha: ['Cozinha', 'Pedido para preparar, na impressora da cozinha.'], motoboy: ['Motoboy', 'Papel que vai com a entrega, na impressora do caixa.'] };
const LADO = { e: 'left', c: 'center', d: 'right' };

// Em tela larga a lista e o papel ficam lado a lado. Em tela estreita, um de cada vez.
const ESTILO = `
@font-face { font-family: Papel; font-weight: 400; src: url(/lib/papel-400.woff2) format('woff2'); } @font-face { font-family: Papel; font-weight: 700; src: url(/lib/papel-700.woff2) format('woff2'); }
.aj-cheio .aj-corpo { container: mi / inline-size; overflow: hidden; }
.aj-corpo > .tela-meio.mi { padding: 0; overflow: hidden; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); gap: 0; }
.mi > .mi-lista { overflow-y: auto; min-height: 0; padding: .2rem .9rem 1rem; display: flex; flex-direction: column; gap: .5rem; } .mi-lista > * { flex: none; }
.mi > .mi-mostra { min-height: 0; display: flex; flex-direction: column; background: #DDE4E0; }
.mi.ver-papel > .mi-lista, .mi.ver-editar > .mi-mostra { display: none; }
.mi-prontos, .mi-opcoes { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
.mi-parte { background: #FFF; border: 1.5px solid var(--fio); border-radius: 14px; } .mi-parte.aberta { border-color: var(--cor); }
.mi-cabeca { display: flex; align-items: center; gap: .4rem; padding: .4rem .5rem; }
.mi-seta { width: 2.6rem; height: 2.6rem; border-radius: 10px; border: 1.5px solid var(--linha); background: #FFF; color: var(--texto); cursor: pointer; display: grid; place-items: center; flex: none; padding: 0; } .mi-seta:disabled { opacity: .35; cursor: default; }
.mi-nome { font: inherit; color: var(--texto); flex: 1; min-width: 0; min-height: 2.6rem; border: 0; background: none; text-align: left; cursor: pointer; padding: .1rem .4rem; line-height: 1.2; }
.mi-nome b { display: block; font-weight: 700; overflow-wrap: anywhere; } .mi-nome span { display: block; font-size: .85rem; color: var(--suave); } .mi-parte.fora .mi-nome b { color: var(--suave); }
.mi-chave { border: 0; background: none; cursor: pointer; width: 3.4rem; height: 2.7rem; padding: 0; flex: none; display: grid; place-items: center; }
.mi-chave i { width: 2.9rem; height: 1.7rem; border-radius: 99px; background: var(--campo); padding: 3px; display: flex; } .mi-chave i::after { content: ''; width: calc(1.7rem - 6px); border-radius: 99px; background: #FFF; } .mi-chave[aria-checked="true"] i { background: var(--cor); justify-content: flex-end; }
.mi-sempre { width: 3.4rem; flex: none; text-align: center; font-size: .75rem; line-height: 1.15; color: var(--suave); }
.mi-dentro { border-top: 1px solid var(--fio); padding: .8rem .9rem 1rem; display: flex; flex-direction: column; gap: .8rem; } .mi-dentro .escolha { display: inline-flex; align-items: center; gap: .5rem; }
.mi-grupo { display: flex; flex-direction: column; gap: .4rem; } .mi-letra { font-family: Papel, monospace; font-weight: 700; line-height: 1; display: inline-block; }
.mi-obs { border-top: 1px dashed var(--linha); padding-top: .8rem; display: flex; flex-direction: column; gap: .8rem; }
.mi-medida { flex: none; display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: .4rem .9rem; padding: .5rem .8rem; font-size: .9rem; line-height: 1.2; }
.mi-rolo { flex: 1; min-height: 0; overflow-y: auto; padding: .4rem .7rem 1.6rem; container: rolo / inline-size; }
.mi-papel { --mm: 4px; width: calc(var(--mm) * var(--larg)); margin: 0 auto; background: #FFF; color: #111; box-sizing: border-box; padding: calc(var(--mm) * 4) calc(var(--mm) * var(--margem)) calc(var(--mm) * 8); font-family: Papel, monospace; box-shadow: 0 2px 4px rgba(16,32,24,.10), 0 14px 34px rgba(16,32,24,.16); }
@supports (width: 1cqw) { .mi-papel { --mm: min(4.9px, calc(100cqw / 80)); } }
.mi-pedaco { display: block; width: 100%; border: 0; padding: 0; margin: 0; background: none; color: inherit; font: inherit; cursor: pointer; border-radius: 3px; } .mi-pedaco:hover { background: #EAF1FB; } .mi-pedaco[aria-current] { box-shadow: 0 0 0 3px #1B4F9C; }
.mi-linha { display: block; overflow: hidden; } .mi-linha > span { display: block; white-space: pre; transform-origin: 0 0; } .mi-desenho { display: block; padding: calc(var(--mm) * 1) 0; } .mi-desenho svg { display: inline-block; vertical-align: top; }
.mi-pe { display: flex; gap: .6rem; } .mi-pe .botao:last-child { flex: 1; } .mi-largo { display: none; }
.aj-cheio .aj-barra .abas button { flex: 1 1 0; justify-content: center; padding: .3rem .4rem; } .aj-cheio .aj-barra .abas { flex: 1 1 15rem; display: flex; flex-wrap: nowrap; }
@container mi (max-width: 24rem) { .mi-pe { gap: .4rem; } .mi-pe .botao { padding: .4rem .55rem; } .mi-pe .icone { display: none; } }
@container mi (min-width: 820px) {
  .aj-corpo > .tela-meio.mi { grid-template-columns: minmax(0, 1fr) minmax(23rem, 27rem); } .mi.ver-papel > .mi-lista, .mi.ver-editar > .mi-mostra { display: flex; } .mi > .mi-lista { padding: .2rem 1.2rem 1.2rem; }
  .aj-barra .abas.mi-lados { display: none; } .aj-cheio .aj-barra .abas { flex: 0 1 26rem; } .mi-largo { display: inline; } .mi-curto { display: none; } .mi-pe .botao:last-child { flex: 0 1 16rem; margin-left: auto; }
}`;

const Abas = ({ nome, opcoes, valor, mudar, classe = '' }) => html`<div class=${'abas ' + classe} role="group" aria-label=${nome}>${opcoes.map(([v, t]) => html`<button key=${v} type="button" aria-pressed=${v === valor} onClick=${() => mudar(v)}>${t}</button>`)}</div>`;
// Uma fila de botões de escolher. letra = mostra um "A" no tamanho de cada opção
const Opcoes = ({ nome, opcoes, valor, mudar, letra }) => html`<div class="mi-grupo" role="group" aria-label=${nome}><span class="forte">${nome}</span><div class="mi-opcoes">${Object.entries(opcoes).map(([v, t]) => html`<button key=${v} type="button" class="escolha" aria-pressed=${v === valor} onClick=${() => mudar(v)}>
  ${letra && html`<span class="mi-letra" aria-hidden="true" style=${`font-size:${6 + 6 * TAMANHOS[v][0]}px;transform:scaleY(${TAMANHOS[v][1] / TAMANHOS[v][0] === 2 ? 1.6 : 1})`}>A</span>`}${t}</button>`)}</div></div>`;

// Uma linha do papel. As medidas vêm em milímetros e a tela multiplica pelo tamanho de um milímetro nela
const mm = (n) => `calc(var(--mm) * ${n.toFixed(3)})`;
function Linha({ l, largura }) {
  if (l.desenho) { const larg = Papel.larguraMm(l); return html`<span class="mi-desenho" style=${`text-align:${LADO[l.pos]}`}><svg aria-hidden="true" viewBox=${`0 0 ${l.desenho.l} ${l.desenho.a}`} shape-rendering="crispEdges" style=${`width:${mm(larg)};height:${mm(larg * l.desenho.a / l.desenho.l)}`}><path d=${Papel.caminho(l.desenho)} /></svg></span>`; }
  const m = Papel.medidas(l, largura);
  return html`<span class="mi-linha" style=${`height:${mm(m.alto)};text-align:${LADO[l.pos]};font-weight:${l.negrito ? 700 : 400};${l.fundo ? 'background:#111;color:#FFF' : ''}`}><span style=${`font-size:${mm(m.letra)};line-height:${mm(m.linha)};height:${mm(m.linha)};transform:scaleY(${m.estica})`}>${l.x}</span></span>`;
}

// O que aparece embaixo do nome de cada parte, na lista
function resumo(x) {
  if (!x.on) return 'Não sai no papel';
  if (x.tipo === 'linha') return 'Separa as partes';
  const desenho = Papel.ehDesenho(x);
  return [(desenho ? NOMES.desenho : NOMES.t)[x.t], (desenho || x.tipo === 'texto') && NOMES.p[x.p], !desenho && x.d !== 'n' && NOMES.d[x.d]].filter(Boolean).join(', ');
}

export function Modelos({ a }) {
  const { ir } = useApp(), lista = useRef();
  const [qual, porQual] = useState('balcao'), [aberta, abrir] = useState(''), [ver, porVer] = useState('editar'), [largura, porLargura] = useState(0);
  const [antes, porAntes] = useState([]); // como estava antes de cada mudança, para o Desfazer
  const chave = 'modelo_' + qual, partes = Papel.arrumar(qual, a.valor(chave)), agora = Papel.guardar(qual, partes);
  const { cfg, dados } = a, doSetor = dados.setores.find((s) => s.ativo !== 0) || { largura: 80 };
  const larg = largura || Number(qual === 'cozinha' ? doSetor.largura : cfg.largura_papel);

  // Toda mudança passa por aqui. Digitar várias letras na mesma frase conta como uma mudança só.
  const mudar = (k, v, junto = '') => {
    porAntes((l) => (junto && l.at(-1)?.junto === junto ? l : [...l.slice(-40), { qual, k, v: a.valor(k), junto }]));
    a.mudar(k, v);
  };
  const porPartes = (nova, junto) => mudar(chave, Papel.guardar(qual, nova), junto);
  const trocar = (id, m, junto) => porPartes(partes.map((x) => (x.id === id ? { ...x, ...m } : x)), junto);
  const mover = (i, d) => { const l = [...partes]; [l[i], l[i + d]] = [l[i + d], l[i]]; porPartes(l); };
  const desfazer = () => { const u = antes.at(-1); porAntes(antes.slice(0, -1)); porQual(u.qual); a.mudar(u.k, u.v); };
  const acrescentar = (tipo) => { const id = tipo + (1 + Math.max(0, ...partes.map((x) => (x.meu && Number(x.id.replace(/\D/g, ''))) || 0))); porPartes([...partes, Papel.minha(id, 'Escreva aqui')]); abrir(id); porVer('editar'); };
  // O logo colorido é guardado também em preto e branco, que é o que a impressora entende
  const ligar = async (x) => {
    try { if (x.id === 'logo' && !x.on && a.valor('logo') && !a.valor('logo_papel')) a.mudar('logo_papel', await logoParaPapel(a.valor('logo'))); trocar(x.id, { on: !x.on }); if (x.id === 'logo' && !x.on) abrir('logo'); } catch (e) { recado(e.message, true); }
  };
  const testar = async () => { const { impressora } = await api(`/modelos/${qual}/teste`, { partes, rodape: a.valor('rodape_cupom'), logo: a.valor('logo_papel') }); await acompanharTeste(impressora); };

  // Ao tocar numa parte do papel, a lista vai até ela
  useEffect(() => {
    const e = aberta && lista.current.querySelector('.mi-parte.aberta'); if (!e) return;
    const p = e.getBoundingClientRect(), l = lista.current.getBoundingClientRect();
    if (p.top < l.top || p.bottom > l.bottom) lista.current.scrollTop += p.top - l.top - 8;
  }, [aberta, ver]);

  const exemplo = Papel.exemplo(qual, { nome_restaurante: a.valor('nome_restaurante'), rodape_cupom: a.valor('rodape_cupom'), logo_papel: a.valor('logo_papel') });
  const pedacos = Papel.porParte(partes, exemplo).filter((y) => y.linhas.length).map((y) => ({ x: y.x, linhas: Papel.diagramar(y.linhas, larg) }));
  const pronto = (id) => Papel.guardar(qual, Papel.pronto(qual, id));

  return html`<${Parte} a=${a} meio=${`mi ver-${ver}`}
      barra=${html`<${Abas} nome="Qual papel" valor=${qual} mudar=${(v) => { porQual(v); abrir(''); porLargura(0); lista.current.scrollTop = 0; }} opcoes=${Object.entries(PAPEIS).map(([k, [n]]) => [k, n])} /><span class="suave mi-largo">${PAPEIS[qual][1]}</span>
        <${Abas} classe="mi-lados" nome="O que ver" valor=${ver} mudar=${porVer} opcoes=${[['editar', 'Editar'], ['papel', 'Ver o papel']]} />`}
      pe=${html`<div class="mi-pe"><button type="button" class="botao claro" disabled=${!antes.length} onClick=${desfazer}>Desfazer</button>
        <${Acao} classe="claro" aria-label="Imprimir um teste" fazer=${testar}><${Icone} nome="impressora" t="1.05" /><span class="mi-largo">Imprimir um teste</span><span class="mi-curto">Testar</span><//>
        <${Acao} disabled=${!a.falta} fazer=${() => a.salvar()}>${a.falta ? 'Salvar' : html`<span class="mi-largo">Tudo salvo</span><span class="mi-curto">Salvo</span>`}<//></div>`}>
    <style>${ESTILO}</style>
    <section class="mi-lista" ref=${lista} aria-label="Partes do papel">
      <div class="mi-prontos" role="group" aria-label="Modelo pronto"><span class="forte">Modelo pronto:</span>
        ${[['padrao', agora === '' ? 'Padrão' : 'Voltar ao padrão'], ['grande', 'Letra grande'], ['economico', 'Gasta menos papel']].map(([id, n]) => html`<button key=${id} type="button" class="escolha" aria-pressed=${agora === pronto(id)} onClick=${() => { abrir(''); mudar(chave, pronto(id)); }}>${n}</button>`)}</div>
      ${partes.map((x, i) => html`<div key=${qual + x.id} class=${`mi-parte${aberta === x.id ? ' aberta' : ''}${x.on ? '' : ' fora'}`}>
        <div class="mi-cabeca"><button type="button" class="mi-seta" aria-label=${'Subir: ' + x.nome} disabled=${!i} onClick=${() => mover(i, -1)}><${Icone} nome="subir" t="1.1" /></button>
          <button type="button" class="mi-seta" aria-label=${'Descer: ' + x.nome} disabled=${i === partes.length - 1} onClick=${() => mover(i, 1)}><${Icone} nome="descer" t="1.1" /></button>
          <button type="button" class="mi-nome" aria-expanded=${aberta === x.id} onClick=${() => abrir(aberta === x.id ? '' : x.id)}><b>${x.nome}</b><span>${resumo(x)}</span></button>
          ${x.fixo ? html`<span class="mi-sempre">Sempre sai</span>` : html`<button type="button" class="mi-chave" role="switch" aria-checked=${x.on} aria-label=${'Sai no papel: ' + x.nome} onClick=${() => ligar(x)}><i></i></button>`}</div>
        ${aberta === x.id && html`<div class="mi-dentro">
          ${x.quando && html`<p class="suave">${x.quando}.</p>`}
          ${x.id === 'logo' && !a.valor('logo') && html`<p class="suave">O restaurante ainda não tem logo.</p><button type="button" class="botao claro" onClick=${() => ir('ajustes/restaurante')}>Escolher o logo em Restaurante</button>`}
          ${x.meu && x.tipo === 'texto' && html`<${Campo} nome="Escreva a frase" maxlength="120" valor=${x.v} mudar=${(v) => trocar(x.id, { v }, 'texto' + x.id)} />`}
          ${x.id === 'rodape' && html`<${Campo} nome="Escreva a frase" ajuda="A mesma frase vale para o balcão e para o motoboy." maxlength="200" valor=${a.valor('rodape_cupom')} mudar=${(v) => mudar('rodape_cupom', v, 'rodape')} />`}
          ${x.tipo !== 'linha' && html`<${Opcoes} nome="Tamanho" letra=${!Papel.ehDesenho(x)} opcoes=${Papel.ehDesenho(x) ? NOMES.desenho : NOMES.t} valor=${x.t} mudar=${(t) => trocar(x.id, { t })} />`}
          ${(x.tipo === 'texto' || Papel.ehDesenho(x)) && html`<${Opcoes} nome="Lugar na linha" opcoes=${NOMES.p} valor=${x.p} mudar=${(p) => trocar(x.id, { p })} />`}
          ${x.tipo !== 'linha' && !Papel.ehDesenho(x) && html`<${Opcoes} nome="Destaque" opcoes=${NOMES.d} valor=${x.d} mudar=${(d) => trocar(x.id, { d })} />`}
          ${x.tipo === 'linha' && html`<p class="suave">Uma linha tracejada, para separar as partes. Use as setas para mudar de lugar.</p>`}
          ${x.tipo === 'itens' && html`<div class="mi-obs"><span class="forte">Observação do item, como "Sem cebola"</span>
            <${Opcoes} nome="Tamanho da observação" letra opcoes=${NOMES.t} valor=${x.obsT} mudar=${(obsT) => trocar(x.id, { obsT })} /><${Opcoes} nome="Destaque da observação" opcoes=${NOMES.d} valor=${x.obsD} mudar=${(obsD) => trocar(x.id, { obsD })} /></div>`}
          ${x.meu && html`<button type="button" class="botao perigo" style="align-self:flex-start" onClick=${() => { abrir(''); porPartes(partes.filter((y) => y.id !== x.id)); }}><${Icone} nome="lixo" t="1.1" />Apagar</button>`}</div>`}</div>`)}
      <div class="mi-prontos"><button type="button" class="botao claro" onClick=${() => acrescentar('minhafrase')}><${Icone} nome="mais" t="1.1" />Acrescentar frase</button><button type="button" class="botao claro" onClick=${() => acrescentar('minhalinha')}><${Icone} nome="mais" t="1.1" />Acrescentar linha</button></div>
    </section>
    <section class="mi-mostra" aria-label="Como vai sair no papel">
      <div class="mi-medida"><${Abas} nome="Largura do papel" valor=${larg} mudar=${porLargura} opcoes=${[[80, '80 mm'], [58, '58 mm']]} /><span>Gasta cerca de <b>${Papel.centimetros(pedacos.flatMap((y) => y.linhas))} cm</b> de papel</span></div>
      <div class="mi-rolo"><div class="mi-papel" style=${`--larg:${larg};--margem:${larg === 58 ? 6 : 5}`}>
        ${pedacos.map(({ x, linhas }) => html`<button key=${x.id} type="button" class="mi-pedaco" aria-label=${'Mudar: ' + x.nome} aria-current=${aberta === x.id ? 'true' : undefined} onClick=${() => { abrir(x.id); porVer('editar'); }}>${linhas.map((l) => html`<${Linha} l=${l} largura=${larg} />`)}</button>`)}</div></div>
    </section><//>`;
}
