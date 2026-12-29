// =====================================================================
// AJUSTES > CARDÁPIO > COPIAR CARDÁPIO
// Traz os produtos do iFood, da 99Food ou de uma planilha, em três passos:
//   1. escolher de onde vem;   2. conferir e marcar;   3. copiar, com as fotos.
// Até tocar em Copiar, nada muda no cardápio. Quem lê e grava é servidor/copiar-cardapio.js.
// =====================================================================
import { html, useState, useEffect, useRef, useApp, api, recado, reais, Acao, Lista, Janela, Espera } from '/base.js';
import { Icone } from '/icones.js';
import { apiSemPressa } from '/paginas/ajustes/comum.js';
import { prepararFoto } from '/paginas/ajustes/foto.js';

const ESTILO = `
.cc-origens { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr)); gap: .75rem; }
.cc-origens > .cartao { display: flex; flex-direction: column; justify-content: space-between; gap: .7rem; }
.cc-texto { font: inherit; width: 100%; min-height: 9rem; padding: .7rem .8rem; border: 1px solid var(--fio); border-radius: 10px; resize: vertical; }
.cc-item { display: flex; align-items: flex-start; gap: .75rem; padding: .6rem .2rem; border-top: 1px solid var(--fio); cursor: pointer; }
.cc-item input { width: 1.5rem; height: 1.5rem; flex: none; margin: .1rem 0 0; accent-color: var(--cor); }
.cc-item .cresce { min-width: 0; overflow-wrap: anywhere; } .cc-cat { gap: .3rem; }
.cc-barra { height: .8rem; border-radius: 99px; background: var(--fio); overflow: hidden; } .cc-barra > div { height: 100%; background: var(--cor); }`;

const COLUNAS = 'Categoria;Produto;Preço;Descrição;Código;Opções';
const MODELO = [COLUNAS, 'Lanches;X-Burger;28,00;Pão, carne e queijo;;Sem cebola | Bacon extra=5,00', 'Bebidas;Refrigerante lata;6,50;;;'].join('\r\n');
const quantos = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

export function CopiarCardapio({ a, fechar }) {
  const [origens, por] = useState(null), [erro, porErro] = useState(''), [origem, escolher] = useState(''), [lido, porLido] = useState(null);
  useEffect(() => { api('/copiar-cardapio').then(por, (e) => porErro(e.message)); }, []);
  const buscar = async (qual, corpo = {}) => { porErro(''); try { porLido({ ...await apiSemPressa('/copiar-cardapio/ler/' + qual, corpo), planilha: qual === 'planilha' }); } catch (e) { porErro(e.message); } };
  if (lido) return html`<${Conferir} a=${a} lido=${lido} fechar=${fechar} voltar=${() => porLido(null)} />`;
  if (origem === 'planilha') return html`<${Planilha} buscar=${buscar} erro=${erro} fechar=${fechar} voltar=${() => { porErro(''); escolher(''); }} />`;
  return html`<${Janela} titulo="Copiar cardápio" largura="52rem" fechar=${fechar}><style>${ESTILO}</style>
    <p>De onde vem o cardápio? Primeiro você confere tudo. Nada muda até tocar em Copiar.</p>
    ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}
    ${!origens ? !erro && html`<${Espera} />` : html`<div class="cc-origens">
      ${origens.map((o) => html`<div key=${o.canal} class="cartao"><div class="coluna" style="gap:.4rem"><h3>${o.nome}</h3>
          <p class="suave">${!o.liberado ? 'Não faz parte do seu plano.' : o.pronto ? 'Produtos, preços, fotos e opções da sua loja no aplicativo.' : 'Falta preencher os dados de acesso que a empresa dá.'}</p></div>
        ${o.liberado && (o.pronto ? html`<${Acao} fazer=${() => buscar(o.canal)}>Buscar no ${o.nome}<//>` : a.eu.papel === 'admin' ? html`<${Preencher} nome=${o.nome} />` : html`<p class="suave">Peça para o Admin.</p>`)}</div>`)}
      <div class="cartao"><div class="coluna" style="gap:.4rem"><h3>Planilha</h3><p class="suave">Do Excel ou do Google Planilhas. Não precisa de autorização de ninguém.</p></div>
        <button type="button" class="botao" onClick=${() => { porErro(''); escolher('planilha'); }}>Usar uma planilha</button></div></div>`}<//>`;
}
function Preencher({ nome }) { const { ir } = useApp(); return html`<button type="button" class="botao claro" aria-label=${'Preencher os dados do ' + nome} onClick=${() => ir('ajustes/aplicativos')}>Preencher os dados</button>`; }

// ---------- Planilha: colar ou escolher o arquivo ----------
function Planilha({ buscar, erro, fechar, voltar }) {
  const [texto, mudar] = useState(''), arquivo = useRef();
  const abrir = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    if (/\.(xlsx?|ods)$/i.test(f.name)) return recado('Este arquivo é do Excel. Abra, copie as linhas e cole aqui.', true);
    if (f.size > 600_000) return recado('Este arquivo é grande demais.', true);
    const dados = await f.arrayBuffer(); let t; // o Excel antigo grava os acentos de outro jeito
    try { t = new TextDecoder('utf-8', { fatal: true }).decode(dados); } catch { t = new TextDecoder('windows-1252').decode(dados); }
    mudar(t);
  };
  const baixar = () => { const l = document.createElement('a'), u = URL.createObjectURL(new Blob(['\uFEFF' + MODELO], { type: 'text/csv;charset=utf-8' })); l.href = u; l.download = 'modelo-cardapio.csv'; l.click(); setTimeout(() => URL.revokeObjectURL(u), 10_000); };
  return html`<${Janela} titulo="Copiar de uma planilha" largura="52rem" fechar=${fechar} pe=${html`
      ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}
      <div class="linha quebra"><button type="button" class="botao claro grande" onClick=${voltar}>Voltar</button><${Acao} classe="grande cresce" disabled=${!texto.trim()} fazer=${() => buscar('planilha', { planilha: texto })}>Conferir<//></div>`}><style>${ESTILO}</style>
    <p>A primeira linha tem os nomes das colunas: <b>${COLUNAS.replaceAll(';', ', ')}</b>. Só Produto e Preço são obrigatórios.</p>
    <p class="suave">Em Opções, separe com uma barra e ponha o preço depois do igual: Sem cebola | Bacon extra=5,00</p>
    <label class="campo">Copie as linhas da planilha e cole aqui<textarea class="cc-texto" spellcheck="false" value=${texto} onInput=${(e) => mudar(e.target.value)}></textarea></label>
    ${!window.ImpressoraAndroid && html`<div class="linha quebra"><input ref=${arquivo} type="file" accept=".csv,.txt,.tsv,.xlsx,.xls,.ods" hidden aria-label="Arquivo da planilha" onChange=${abrir} />
      <button type="button" class="botao claro" onClick=${() => arquivo.current.click()}><${Icone} nome="cardapio" t="1.1" />Escolher arquivo CSV</button>
      <button type="button" class="botao claro" onClick=${baixar}><${Icone} nome="baixar" t="1.1" />Baixar modelo</button></div>`}<//>`;
}

// ---------- Conferir, copiar e trazer as fotos ----------
function Conferir({ a, lido, fechar, voltar }) {
  const { setores } = a.dados, todos = lido.categorias.flatMap((c) => c.produtos);
  // Já vem marcado só o que é novo: assim ninguém troca um preço sem querer
  const [marcados, marcar] = useState(() => new Set(todos.filter((p) => !p.existe).map((p) => p.n)));
  const [lugares, porLugares] = useState({}), [erro, porErro] = useState(''), [feito, porFeito] = useState(null), [fotos, porFotos] = useState({ foram: 0, falharam: 0 });
  const aberta = useRef(true); useEffect(() => () => { aberta.current = false; }, []);
  const trocar = (ns, sim) => marcar((x) => { const s = new Set(x); for (const n of ns) if (sim) s.add(n); else s.delete(n); return s; });
  const copiar = async () => {
    porErro(''); let r;
    try { r = await apiSemPressa('/copiar-cardapio/' + lido.leitura, { produtos: [...marcados], setores: lugares }); } catch (e) { return porErro(e.message); }
    porFeito(r); trazerFotos(r.fotos);
  };
  // Uma foto de cada vez. Se uma falhar, o produto continua lá, sem foto
  const trazerFotos = async (lista) => {
    for (const { n, produto_id } of lista) {
      if (!aberta.current) break;
      let deu = true;
      try {
        const r = await fetch(`/api/copiar-cardapio/${lido.leitura}/foto/${n}`, { signal: AbortSignal.timeout(30_000) }); if (!r.ok) throw new Error();
        await api(`/produtos/${produto_id}/foto`, { imagem: await prepararFoto(await r.blob()) });
      } catch { deu = false; }
      if (aberta.current) porFotos((x) => ({ foram: x.foram + (deu ? 1 : 0), falharam: x.falharam + (deu ? 0 : 1) }));
    }
    await a.recarregar();
  };
  if (feito) {
    const total = feito.fotos.length, passou = fotos.foram + fotos.falharam, acabou = passou >= total;
    return html`<${Janela} titulo=${acabou ? 'Cardápio copiado' : 'Trazendo as fotos'} fechar=${fechar} pe=${html`<button type="button" class=${'botao grande largo' + (acabou ? '' : ' claro')} onClick=${fechar}>${acabou ? 'Pronto' : 'Parar de trazer fotos'}</button>`}><style>${ESTILO}</style>
      <p><b>${quantos(feito.criados, 'produto novo', 'produtos novos')}</b>${feito.mudados > 0 && ` e ${quantos(feito.mudados, 'atualizado', 'atualizados')}`}.</p>
      ${feito.pulados > 0 && html`<p class="aviso">${quantos(feito.pulados, 'produto vem da matriz e não mudou', 'produtos vêm da matriz e não mudaram')}.</p>`}
      ${total > 0 && html`<div class="coluna" style="gap:.4rem" role="status"><p>Fotos: ${passou} de ${total}</p><div class="cc-barra"><div style=${`width:${(passou / total) * 100}%`}></div></div></div>`}
      ${acabou && fotos.falharam > 0 && html`<p class="aviso">${quantos(fotos.falharam, 'foto não veio', 'fotos não vieram')}. Dá para colocar em Mudar, no produto.</p>`}
      ${acabou && html`<p class="suave">Confira os preços antes de vender.</p>`}<//>`;
  }
  const existem = todos.filter((p) => p.existe).length;
  return html`<${Janela} titulo="Conferir o cardápio" largura="58rem" fechar=${fechar} pe=${html`
      ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}
      <div class="linha quebra"><button type="button" class="botao claro grande" onClick=${voltar}>Voltar</button><${Acao} classe="grande cresce" disabled=${!marcados.size} fazer=${copiar}>${marcados.size ? `Copiar ${quantos(marcados.size, 'produto', 'produtos')}` : 'Marque os produtos'}<//></div>`}><style>${ESTILO}</style>
    ${!lido.planilha && html`<p class="aviso">Os preços são os do aplicativo. Se no balcão você cobra menos, acerte depois em Mudar, no produto.</p>`}
    ${existem > 0 && html`<p>${quantos(existem, 'produto já existe aqui e veio desmarcado', 'produtos já existem aqui e vieram desmarcados')}. Se você marcar, o preço, a descrição e as opções mudam para os de lá.</p>`}
    ${lido.categorias.map((c) => { const ns = c.produtos.map((p) => p.n), todas = ns.every((n) => marcados.has(n)); return html`<section key=${c.nome} class="cartao coluna cc-cat" aria-label=${c.nome}>
      <div class="linha entre quebra"><h3>${c.nome}</h3><button type="button" class="botao claro" aria-label=${`${todas ? 'Desmarcar' : 'Marcar'} todos de ${c.nome}`} onClick=${() => trocar(ns, !todas)}>${todas ? 'Desmarcar todos' : 'Marcar todos'}</button></div>
      ${c.nova && setores.length > 1 && html`<${Lista} nome="Onde é preparado?" valor=${lugares[c.nome] || setores[0].id} mudar=${(v) => porLugares((x) => ({ ...x, [c.nome]: Number(v) }))} opcoes=${setores.map((s) => [s.id, s.nome])} />`}
      <div>${c.produtos.map((p) => html`<label key=${p.n} class="cc-item"><input type="checkbox" checked=${marcados.has(p.n)} onChange=${(e) => trocar([p.n], e.target.checked)} />
        <div class="cresce"><div class="forte">${p.nome}</div>${p.descricao && html`<div class="suave">${p.descricao}</div>`}
          ${p.opcoes.length > 0 && html`<div class="suave">Opções: ${p.opcoes.map((o) => o.nome + (o.preco ? ` + ${reais(o.preco)}` : '')).join(', ')}</div>`}
          ${p.avisos.map((t) => html`<div><span class="etiqueta amarela">${t}</span></div>`)}</div>
        <div style="text-align:right"><div class="forte valor">${reais(p.preco)}</div>${p.existe && html`<span class="etiqueta">${p.existe.da_matriz ? 'Vem da matriz' : p.existe.preco === p.preco ? 'Já existe' : `Aqui: ${reais(p.existe.preco)}`}</span>`}${!p.disponivel && html`<div><span class="etiqueta vermelha">Em falta</span></div>`}</div></label>`)}</div></section>`; })}
    ${lido.fora.length > 0 && html`<section class="cartao coluna cc-cat" aria-label="Não vieram"><h3>Não vieram</h3>${lido.fora.map((f) => html`<p><b>${f.nome}</b>: ${f.motivo}.</p>`)}</section>`}<//>`;
}
