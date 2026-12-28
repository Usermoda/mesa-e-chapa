// AJUSTES > CARDÁPIO: produtos, categorias e opções
import { html, useState, api, recado, reais, centavos, paraCampo, semAcento, Acao, Campo, CampoDinheiro, Lista, SimNao } from '/base.js';
import { Ficha, numeroInteiro } from '/paginas/ajustes/comum.js';

const dinheiro = (t, nome) => { const c = centavos(t); if (c === null) throw new Error(`${nome}: digite um valor, como 12,50.`); return c; };

export function Cardapio({ a }) {
  const [parte, mudar] = useState('produtos');
  return html`<h2>Cardápio</h2>
    <div class="linha quebra" role="group" aria-label="Parte do cardápio">${[['produtos', 'Produtos'], ['categorias', 'Categorias'], ['opcoes', 'Opções']].map(([k, t]) => html`<button type="button" class="escolha" aria-pressed=${parte === k} onClick=${() => mudar(k)}>${t}</button>`)}</div>
    ${parte === 'produtos' ? html`<${Produtos} a=${a} />` : parte === 'categorias' ? html`<${Categorias} a=${a} />` : html`<${Opcoes} a=${a} />`}`;
}

// ---------- Produtos ----------
function Produtos({ a }) {
  const { produtos, categorias } = a.dados;
  const [busca, buscar] = useState(''), [cat, mudarCat] = useState(''), [aberto, abrir] = useState(null); // aberto: produto ou 'novo'
  const nomeCat = (id) => categorias.find((c) => c.id === id)?.nome || 'Sem categoria';
  const lista = produtos.filter((p) => (!cat || p.categoria_id === Number(cat)) && semAcento(p.nome).includes(semAcento(busca))).sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'));
  if (!categorias.length) return html`<p class="aviso">Primeiro crie uma categoria, como Lanches ou Bebidas.</p>`;
  return html`<button type="button" class="botao grande" onClick=${() => abrir('novo')}>Cadastrar um produto</button>
    <div class="aj-dois"><${Campo} nome="Procurar produto" type="search" valor=${busca} mudar=${buscar} />
      <${Lista} nome="Mostrar" valor=${cat} mudar=${mudarCat} opcoes=${[['', 'Todas as categorias'], ...categorias.map((c) => [c.id, c.nome])]} /></div>
    <div>${lista.map((p) => html`<div key=${p.id} class="linha quebra aj-linha">
      <div class="cresce" style="flex-basis:11rem"><div class="forte">${p.nome}</div><div class="suave">${nomeCat(p.categoria_id)}</div></div>
      <span class="forte valor">${reais(p.preco)}</span>
      <${Acao} classe=${p.disponivel ? 'claro' : 'perigo'} style="min-width:7.5rem" aria-label=${`${p.nome}: ${p.disponivel ? 'tem hoje' : 'em falta'}. Toque para trocar`} fazer=${async () => { await api('/cadastro/produtos/' + p.id, { disponivel: !p.disponivel }); await a.recarregar(); recado(p.disponivel ? `${p.nome}: em falta` : `${p.nome}: tem hoje`); }}>${p.disponivel ? 'Tem hoje' : 'Em falta'}<//>
      <button type="button" class="botao claro" aria-label=${'Mudar ' + p.nome} onClick=${() => abrir(p)}>Mudar</button></div>`)}
      ${!lista.length && html`<p class="centro suave">Nenhum produto encontrado.</p>`}</div>
    ${aberto && html`<${FichaProduto} a=${a} item=${aberto === 'novo' ? null : aberto} categoria=${cat || categorias[0].id} fechar=${() => abrir(null)} />`}`;
}

// Campos que só o contador sabe responder: [coluna, nome, quantos números]
const FISCAIS = [['ncm', 'NCM', 8], ['cest', 'CEST', 7], ['cfop', 'CFOP', 4], ['csosn_cst', 'CSOSN ou CST', 3], ['origem', 'Origem', 1], ['unidade', 'Unidade', 6], ['cst_ibscbs', 'CST IBS/CBS', 3], ['cclasstrib', 'cClassTrib', 6]];

function FichaProduto({ a, item, categoria, fechar }) {
  const p = item || { nome: '', categoria_id: Number(categoria), disponivel: 1, controla_estoque: 0, estoque_minimo: 0, codigo: '', ncm: '', cest: '', cfop: '', csosn_cst: '', origem: '0', unidade: 'UN', cst_ibscbs: '', cclasstrib: '' };
  const inicial = { ...Object.fromEntries(['nome', 'categoria_id', 'disponivel', 'controla_estoque', 'codigo', ...FISCAIS.map(([k]) => k)].map((k) => [k, p[k]])), preco: item ? paraCampo(p.preco) : '', estoque_minimo: String(p.estoque_minimo) };
  const montar = (f) => {
    const corpo = { ...f, nome: f.nome.trim(), preco: dinheiro(f.preco, 'Preço'), categoria_id: Number(f.categoria_id), disponivel: f.disponivel ? 1 : 0, controla_estoque: f.controla_estoque ? 1 : 0 };
    if (f.controla_estoque) corpo.estoque_minimo = numeroInteiro(f.estoque_minimo, 'Avisar quando chegar em'); else delete corpo.estoque_minimo;
    return corpo;
  };
  return html`<${Ficha} a=${a} tabela="produtos" item=${item} inicial=${inicial} montar=${montar} fechar=${fechar} titulo=${item ? 'Mudar produto' : 'Novo produto'}
    apagar=${`${p.nome} sai do cardápio. As vendas antigas continuam guardadas.`}
    campos=${(f, m) => html`
      <${Campo} nome="Nome" valor=${f.nome} mudar=${m('nome')} maxlength="80" />
      <${CampoDinheiro} nome="Preço (R$)" valor=${f.preco} mudar=${m('preco')} />
      <${Lista} nome="Categoria" valor=${f.categoria_id} mudar=${m('categoria_id')} opcoes=${a.dados.categorias.map((c) => [c.id, c.nome])} />
      <${SimNao} nome="Tem hoje?" ajuda="Não: o garçom vê que está em falta." valor=${f.disponivel} mudar=${m('disponivel')} />
      <${SimNao} nome="Controlar o estoque?" ajuda="Cada venda diminui a quantidade." valor=${f.controla_estoque} mudar=${m('controla_estoque')} />
      ${!!f.controla_estoque && html`<${Campo} nome="Avisar quando chegar em" ajuda="A quantidade que você tem é colocada na tela Estoque." inputmode="numeric" valor=${f.estoque_minimo} mudar=${m('estoque_minimo')} />`}
      <details><summary class="aj-resumo">Dados para nota fiscal e aplicativos</summary><div class="coluna" style="padding-top:.5rem">
        <p class="aviso">Não precisa preencher para vender. Os dados da nota quem informa é o seu contador.</p>
        <${Campo} nome="Código no iFood ou 99Food" ajuda="Use o mesmo código cadastrado no aplicativo." valor=${f.codigo} mudar=${m('codigo')} maxlength="40" />
        <div class="aj-dois">${FISCAIS.map(([k, nome, max]) => html`<${Campo} nome=${nome} valor=${f[k]} mudar=${m(k)} maxlength=${max} inputmode=${k === 'unidade' ? 'text' : 'numeric'} />`)}</div>
      </div></details>`} />`;
}

// ---------- Categorias ----------
function Categorias({ a }) {
  const { categorias, setores } = a.dados; const [aberta, abrir] = useState(null);
  const item = aberta === 'nova' ? null : aberta;
  // Troca de lugar com a vizinha e grava a ordem de quem mudou
  const mover = async (i, para) => {
    const nova = [...categorias]; [nova[i], nova[para]] = [nova[para], nova[i]];
    for (const [ordem, c] of nova.entries()) if (c.ordem !== ordem) await api('/cadastro/categorias/' + c.id, { ordem });
    await a.recarregar();
  };
  return html`<p class="suave">O garçom vê as categorias nesta ordem.</p>
    <button type="button" class="botao grande" onClick=${() => abrir('nova')}>Criar uma categoria</button>
    <div>${categorias.map((c, i) => { const s = setores.find((x) => x.id === c.setor_id); return html`<div key=${c.id} class="linha quebra aj-linha">
      <div class="cresce" style="flex-basis:11rem"><div class="forte">${c.nome}</div>${s ? html`<div class="suave">Preparado em: ${s.nome}</div>` : html`<span class="etiqueta vermelha">Escolha onde é preparado</span>`}</div>
      <${Acao} classe="claro" disabled=${i === 0} aria-label=${'Subir ' + c.nome} fazer=${() => mover(i, i - 1)}>Subir<//>
      <${Acao} classe="claro" disabled=${i === categorias.length - 1} aria-label=${'Descer ' + c.nome} fazer=${() => mover(i, i + 1)}>Descer<//>
      <button type="button" class="botao claro" aria-label=${'Mudar ' + c.nome} onClick=${() => abrir(c)}>Mudar</button></div>`; })}</div>
    ${aberta && html`<${Ficha} a=${a} tabela="categorias" item=${item} titulo=${item ? 'Mudar categoria' : 'Nova categoria'} fechar=${() => abrir(null)}
      inicial=${{ nome: item?.nome || '', setor_id: item ? item.setor_id || '' : setores[0].id }} apagar=${`A categoria ${item?.nome} some do cardápio.`}
      montar=${(f) => { if (!f.setor_id) throw new Error('Escolha onde é preparado.'); return { nome: f.nome.trim(), setor_id: Number(f.setor_id), ...(item ? {} : { ordem: Math.min(999, Math.max(-1, ...categorias.map((c) => c.ordem)) + 1) }) }; }}
      campos=${(f, m) => html`<${Campo} nome="Nome" ajuda="Exemplo: Lanches, Bebidas, Doces." valor=${f.nome} mudar=${m('nome')} maxlength="40" />
        <${Lista} nome="Onde é preparado?" ajuda="O pedido sai na impressora deste lugar. Para criar outro lugar, vá em Impressoras." valor=${f.setor_id} mudar=${m('setor_id')} opcoes=${[...(f.setor_id ? [] : [['', 'Escolha']]), ...setores.map((s) => [s.id, s.nome])]} />`} />`}`;
}

// ---------- Opções: "Sem cebola", "Bacon extra" ----------
function Opcoes({ a }) {
  const { categorias, opcoes } = a.dados; const [aberta, abrir] = useState(null); // aberta: { categoria, item }
  if (!categorias.length) return html`<p class="aviso">Primeiro crie uma categoria, como Lanches ou Bebidas.</p>`;
  return html`<p class="suave">São as escolhas do cliente, como "Sem cebola" ou "Bacon extra". Valem para todos os produtos da categoria.</p>
    ${categorias.map((c) => html`<div key=${c.id} class="aj-item coluna"><div class="linha entre quebra"><h3>${c.nome}</h3><button type="button" class="botao claro" aria-label=${'Criar opção em ' + c.nome} onClick=${() => abrir({ categoria: c })}>Criar opção</button></div>
      <div class="linha quebra">${opcoes.filter((o) => o.categoria_id === c.id).map((o) => html`<button key=${o.id} type="button" class="escolha" aria-label=${'Mudar ' + o.nome} onClick=${() => abrir({ categoria: c, item: o })}>${o.nome}${o.preco > 0 && ` + ${reais(o.preco)}`}</button>`)}
        ${!opcoes.some((o) => o.categoria_id === c.id) && html`<span class="suave">Nenhuma opção.</span>`}</div></div>`)}
    ${aberta && html`<${Ficha} a=${a} tabela="opcoes" item=${aberta.item} titulo=${aberta.item ? 'Mudar opção' : `Nova opção de ${aberta.categoria.nome}`} fechar=${() => abrir(null)}
      inicial=${{ nome: aberta.item?.nome || '', preco: aberta.item ? paraCampo(aberta.item.preco) : '0,00' }} apagar=${`A opção ${aberta.item?.nome} não vai mais aparecer.`}
      montar=${(f) => ({ nome: f.nome.trim(), preco: dinheiro(f.preco, 'Preço'), categoria_id: aberta.categoria.id })}
      campos=${(f, m) => html`<${Campo} nome="Nome" ajuda="Exemplo: Sem cebola." valor=${f.nome} mudar=${m('nome')} maxlength="60" />
        <${CampoDinheiro} nome="Quanto cobra a mais? (R$)" ajuda="Deixe 0,00 se não cobra." valor=${f.preco} mudar=${m('preco')} />`} />`}`;
}
