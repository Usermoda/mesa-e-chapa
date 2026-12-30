// AJUSTES > CARDÁPIO: produtos e categorias (as opções ficam em opcoes.js e a foto em foto.js)
import { html, useState, api, recado, reais, centavos, paraCampo, semAcento, Acao, Campo, CampoDinheiro, Lista, SimNao, Janela } from '/base.js';
import { Icone } from '/icones.js';
import { Foto } from '/comida.js';
import { Ficha, Parte, Novo, Mudar, numeroInteiro } from '/paginas/ajustes/comum.js';
import { CampoFoto } from '/paginas/ajustes/foto.js';
import { Sobra } from '/paginas/estoque.js';
import { CopiarCardapio } from '/paginas/ajustes/copiar-cardapio.js';
import { Opcoes, OpcoesDoProduto, OferecerOpcoes, dinheiro } from '/paginas/ajustes/opcoes.js';

export function Cardapio({ a }) {
  const { categorias } = a.dados;
  const [parte, mudar] = useState('produtos'), [aberto, abrir] = useState(null); // aberto: o produto ou a categoria da janela, ou 'novo'
  const [busca, buscar] = useState(''), [cat, mudarCat] = useState(''), [copiando, copiar] = useState(false);
  const trocar = (k) => { mudar(k); abrir(null); };
  const abas = html`<div class="abas" role="group" aria-label="Parte do cardápio">${[['produtos', 'Produtos'], ['categorias', 'Categorias'], ['opcoes', 'Opções']].map(([k, t]) => html`<button type="button" aria-pressed=${parte === k} onClick=${() => trocar(k)}>${t}</button>`)}</div>`;
  const procurar = parte === 'produtos' && categorias.length > 0 && html`
    <div class="campo procurar"><${Icone} nome="busca" /><input type="search" aria-label="Procurar produto" placeholder="Procurar produto" autocomplete="off" value=${busca} onInput=${(e) => buscar(e.target.value)} /></div>
    <div class="campo"><select aria-label="Mostrar" value=${cat} onChange=${(e) => mudarCat(e.target.value)}><option value="">Todas as categorias</option>${categorias.map((c) => html`<option value=${c.id} selected=${String(c.id) === cat}>${c.nome}</option>`)}</select></div>`;
  const novo = parte === 'categorias' ? html`<${Novo} abrir=${() => abrir('novo')}>Nova categoria<//>` : parte === 'produtos' && categorias.length > 0 && html`<${Novo} abrir=${() => abrir('novo')}>Novo produto<//>`;
  return html`<${Parte} a=${a} botao=${parte === 'produtos' ? html`<div class="linha quebra aj-topo-botoes"><button type="button" class="botao claro" onClick=${() => copiar(true)}><${Icone} nome="baixar" t="1.1" />Copiar cardápio</button>${novo}</div>` : novo} barra=${html`${abas}${procurar}`}>
    ${a.cfg.matriz_cardapio && html`<p class="aviso">O cardápio vem da matriz. Aqui você muda ${a.cfg.matriz_precos === '1' ? 'o preço, ' : ''}o estoque e o que tem hoje. Produto criado aqui é só desta loja.</p>`}
    ${parte === 'produtos' ? html`<${Produtos} a=${a} busca=${busca} cat=${cat} aberto=${aberto} abrir=${abrir} />` : parte === 'categorias' ? html`<${Categorias} a=${a} aberta=${aberto} abrir=${abrir} />` : html`<${Opcoes} a=${a} />`}
    ${copiando && html`<${CopiarCardapio} a=${a} fechar=${() => copiar(false)} />`}<//>`;
}

// ---------- Produtos ----------
function Produtos({ a, busca, cat, aberto, abrir }) {
  const { produtos, categorias } = a.dados;
  const [problema, avisar] = useState(null); // o produto foi salvo, mas a foto ou uma opção não
  const nomeCat = (id) => categorias.find((c) => c.id === id)?.nome || 'Sem categoria';
  const lista = produtos.filter((p) => (!cat || p.categoria_id === Number(cat)) && semAcento(p.nome).includes(semAcento(busca.trim()))).sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'));
  if (!categorias.length) return html`<p class="aviso">Primeiro crie uma categoria, como Lanches ou Bebidas.</p>`;
  return html`${lista.length ? html`<div class="aj-cartoes">${lista.map((p) => html`<div key=${p.id} class="cartao aj-produto">
      <div class="linha"><div class="foto-caixa"><${Foto} produto=${p} /></div>
        <div class="cresce"><div class="forte">${p.nome}</div><div class="suave">${nomeCat(p.categoria_id)}</div></div><span class="forte valor">${reais(p.preco)}</span></div>
      <div class="aj-botoes"><${Acao} classe=${p.disponivel ? 'claro' : 'perigo'} aria-label=${`${p.nome}: ${p.disponivel ? 'tem hoje' : 'em falta'}. Toque para trocar`} fazer=${async () => { await api('/cadastro/produtos/' + p.id, { disponivel: !p.disponivel }); await a.recarregar(); recado(p.disponivel ? `${p.nome}: em falta` : `${p.nome}: tem hoje`); }}><${Icone} nome=${p.disponivel ? 'certo' : 'cancelar'} t="1.05" />${p.disponivel ? 'Tem hoje' : 'Em falta'}<//>
        <${Mudar} nome=${p.nome} abrir=${() => abrir(p)} /></div></div>`)}</div>`
      : html`<div class="vazio"><${Icone} nome="cardapio" t="3" /><p>Nenhum produto encontrado.</p></div>`}
    ${aberto && html`<${FichaProduto} a=${a} item=${aberto === 'novo' ? null : aberto} categoria=${cat || categorias[0].id} fechar=${() => abrir(null)} avisar=${avisar} />`}
    ${problema && html`<${Janela} titulo="Faltou uma parte" fechar=${() => avisar(null)} pe=${html`<button type="button" class="botao grande largo" onClick=${() => avisar(null)}>Entendi</button>`}>
      <p><b>${problema.nome} foi salvo.</b></p>${problema.faltou.map((t) => html`<p class="aviso erro">${t}</p>`)}<p>Para tentar de novo, toque em Mudar no produto ${problema.nome}.</p><//>`}`;
}

// Campos que só o contador sabe responder: [coluna, nome, quantos números]
const FISCAIS = [['ncm', 'NCM', 8], ['cest', 'CEST', 7], ['cfop', 'CFOP', 4], ['csosn_cst', 'CSOSN ou CST', 3], ['origem', 'Origem', 1], ['unidade', 'Unidade', 6], ['cst_ibscbs', 'CST IBS/CBS', 3], ['cclasstrib', 'cClassTrib', 6]];

function FichaProduto({ a, item, categoria, fechar, avisar }) {
  const [imagem, mudarImagem] = useState(null), [novas, mudarNovas] = useState([]), [rascunho, mudarRascunho] = useState(null); // foto e opções que esperam o Salvar
  const p = item || { nome: '', descricao: '', online: 1, alcoolico: 0, categoria_id: Number(categoria), disponivel: 1, controla_estoque: 0, estoque_minimo: 0, codigo: '', ncm: '', cest: '', cfop: '', csosn_cst: '', origem: '0', unidade: 'UN', cst_ibscbs: '', cclasstrib: '' };
  const inicial = { ...Object.fromEntries(['nome', 'descricao', 'online', 'alcoolico', 'categoria_id', 'disponivel', 'controla_estoque', 'codigo', ...FISCAIS.map(([k]) => k)].map((k) => [k, p[k]])), preco: item ? paraCampo(p.preco) : '', estoque_minimo: String(p.estoque_minimo) };
  const custoAntes = item?.custo != null ? paraCampo(item.custo) : '', [custo, mudarCusto] = useState(custoAntes); // grava separado: é de cada loja, mesmo quando o produto vem da matriz
  const montar = (f) => {
    if (custo.trim()) dinheiro(custo, 'Quanto custa para você');
    if (rascunho?.nome.trim()) throw new Error('Falta tocar em Criar para guardar a opção.');
    const corpo = { ...f, nome: f.nome.trim(), descricao: f.descricao.trim(), online: f.online ? 1 : 0, alcoolico: f.alcoolico ? 1 : 0, preco: dinheiro(f.preco, 'Preço'), categoria_id: Number(f.categoria_id), disponivel: f.disponivel ? 1 : 0, controla_estoque: f.controla_estoque ? 1 : 0 };
    if (f.controla_estoque) corpo.estoque_minimo = numeroInteiro(f.estoque_minimo, 'Avisar quando chegar em'); else delete corpo.estoque_minimo;
    return corpo;
  };
  // Depois de salvar o produto: envia a foto e as opções. Se algo falhar, o produto continua salvo e a pessoa é avisada.
  const depois = async (id, nome) => {
    const faltou = [];
    if (custo !== custoAntes) try { await api(`/estoque/${id}/custo`, { custo: custo.trim() ? dinheiro(custo, 'Custo') : null }); } catch (e) { faltou.push(`O custo não foi guardado. ${e.message}`); }
    if (imagem !== null) try { await (imagem ? api(`/produtos/${id}/foto`, { imagem }) : api(`/produtos/${id}/foto`, null, 'DELETE')); } catch (e) { faltou.push(`A foto não foi ${imagem ? 'guardada' : 'tirada'}. ${e.message}`); }
    for (const o of novas) try { await api('/cadastro/opcoes', { ...o, produto_id: id }); } catch (e) { faltou.push(`A opção ${o.nome} não foi criada. ${e.message}`); }
    if (faltou.length) avisar({ nome, faltou });
  };
  return html`<${Ficha} a=${a} tabela="produtos" item=${item} inicial=${inicial} montar=${montar} depois=${depois} fechar=${fechar} largura="58rem" titulo=${item ? 'Mudar produto' : 'Novo produto'}
    apagar=${`${p.nome} sai do cardápio. As vendas antigas continuam guardadas.`}
    campos=${(f, m) => { const cat = a.dados.categorias.find((c) => c.id === Number(f.categoria_id)) || a.dados.categorias[0]; return html`<div class="aj-blocos"><div class="coluna">
      <${CampoFoto} produto=${{ ...p, nome: f.nome }} imagem=${imagem} mudar=${mudarImagem} />
      <${Campo} nome="Nome" valor=${f.nome} mudar=${m('nome')} maxlength="80" />
      <div class="aj-dois"><${CampoDinheiro} nome="Preço (R$)" valor=${f.preco} mudar=${m('preco')} />
        <${Lista} nome="Categoria" valor=${f.categoria_id} mudar=${m('categoria_id')} opcoes=${a.dados.categorias.map((c) => [c.id, c.nome])} /></div>
      <${CampoDinheiro} nome="Quanto custa para você? (R$)" ajuda=${centavos(custo) !== null && centavos(f.preco) ? html`<${Sobra} preco=${centavos(f.preco)} custo=${custo === custoAntes ? item.custo : centavos(custo)} />` : 'O cliente e o garçom não veem. Se não souber, deixe vazio.'} valor=${custo} mudar=${mudarCusto} maxlength="14" />
      <${Campo} nome="Descrição" ajuda="O que vem nele. Aparece no cardápio online. Pode deixar vazio." valor=${f.descricao} mudar=${m('descricao')} maxlength="200" />
      <${SimNao} nome="É bebida alcoólica?" ajuda="Sim: não aparece no cardápio online, porque a lei pede conferir a idade antes de vender pela internet. No caixa, nas mesas e no delivery nada muda." valor=${f.alcoolico} mudar=${m('alcoolico')} />
      ${!f.alcoolico && html`<${SimNao} nome="Mostrar no cardápio online?" valor=${f.online} mudar=${m('online')} />`}
      <${SimNao} nome="Tem hoje?" ajuda="Não: aparece como em falta." valor=${f.disponivel} mudar=${m('disponivel')} />
      <${SimNao} nome="Controlar o estoque?" ajuda="Cada venda diminui a quantidade." valor=${f.controla_estoque} mudar=${m('controla_estoque')} />
      ${!!f.controla_estoque && html`<${Campo} nome="Avisar quando chegar em" ajuda="A quantidade que você tem é colocada na tela Estoque." inputmode="numeric" valor=${f.estoque_minimo} mudar=${m('estoque_minimo')} />`}
      </div><div class="coluna"><${OpcoesDoProduto} a=${a} item=${item} categoria=${cat} novas=${novas} mudarNovas=${mudarNovas} rascunho=${rascunho} mudarRascunho=${mudarRascunho} />
      <details><summary class="aj-resumo">Dados para nota fiscal e aplicativos</summary><div class="coluna" style="padding-top:.5rem">
        <p class="aviso">Não precisa preencher para vender. Os dados da nota quem informa é o seu contador.</p>
        <${Campo} nome="Código no iFood ou 99Food" ajuda="Use o mesmo código cadastrado no aplicativo." valor=${f.codigo} mudar=${m('codigo')} maxlength="40" />
        <div class="aj-dois">${FISCAIS.map(([k, nome, max]) => html`<${Campo} nome=${nome} valor=${f[k]} mudar=${m(k)} maxlength=${max} inputmode=${k === 'unidade' ? 'text' : 'numeric'} />`)}</div>
      </div></details></div></div>`; }} />`;
}

// ---------- Categorias ----------
const BEBIDA = /\b(bebidas?|refri\w*|sucos?|cervejas?|chopps?|drinks?|drinques?|vinhos?|aguas?)\b/; // já começa em Sim (a mesma regra de servidor/destaque.js)
function Categorias({ a, aberta, abrir }) {
  const { categorias, setores } = a.dados, [nova, oferecer] = useState(null); // nova: categoria que acabou de nascer
  const item = aberta === 'novo' ? null : aberta;
  // Troca de lugar com a vizinha e grava a ordem de quem mudou
  const mover = async (i, para) => {
    const lista = [...categorias]; [lista[i], lista[para]] = [lista[para], lista[i]];
    for (const [ordem, c] of lista.entries()) if (c.ordem !== ordem) await api('/cadastro/categorias/' + c.id, { ordem });
    await a.recarregar();
  };
  return html`<p class="suave">Aparecem nesta ordem na hora do pedido.</p>
    <div class="coluna" style="gap:.6rem">${categorias.map((c, i) => { const s = setores.find((x) => x.id === c.setor_id); return html`<div key=${c.id} class="cartao linha quebra aj-categoria" style="padding:.7rem .9rem">
      <div class="cresce" style="flex-basis:11rem"><div class="forte">${c.nome}</div>${s ? html`<div class="suave">Preparado em: ${s.nome}${c.destacar ? '. Em destaque na entrega' : ''}</div>` : html`<span class="etiqueta vermelha">Escolha onde é preparado</span>`}</div>
      <div class="linha" style="gap:.5rem"><${Acao} classe="claro redondo" disabled=${i === 0} aria-label=${'Subir ' + c.nome} fazer=${() => mover(i, i - 1)}><${Icone} nome="subir" t="1.15" /><//>
        <${Acao} classe="claro redondo" disabled=${i === categorias.length - 1} aria-label=${'Descer ' + c.nome} fazer=${() => mover(i, i + 1)}><${Icone} nome="descer" t="1.15" /><//>
        <${Mudar} nome=${c.nome} abrir=${() => abrir(c)} /></div></div>`; })}</div>
    ${aberta && html`<${Ficha} a=${a} tabela="categorias" item=${item} titulo=${item ? 'Mudar categoria' : 'Nova categoria'} fechar=${() => abrir(null)}
      depois=${(id, nome) => { if (!item) oferecer({ id, nome }); }}
      inicial=${{ nome: item?.nome || '', setor_id: item ? item.setor_id || '' : setores[0].id, destacar: item ? item.destacar : null }} apagar=${`A categoria ${item?.nome} some do cardápio.`}
      montar=${(f) => { if (!f.setor_id) throw new Error('Escolha onde é preparado.'); return { nome: f.nome.trim(), setor_id: Number(f.setor_id), ...(f.destacar !== null && { destacar: f.destacar }), ...(item ? {} : { ordem: Math.min(999, Math.max(-1, ...categorias.map((c) => c.ordem)) + 1) }) }; }}
      campos=${(f, m) => html`<${Campo} nome="Nome" ajuda="Exemplo: Lanches, Bebidas, Doces." valor=${f.nome} mudar=${m('nome')} maxlength="40" />
        <${Lista} nome="Onde é preparado?" ajuda="O pedido sai na impressora deste lugar. Para criar outro lugar, vá em Impressoras." valor=${f.setor_id} mudar=${m('setor_id')} opcoes=${[...(f.setor_id ? [] : [['', 'Escolha']]), ...setores.map((s) => [s.id, s.nome])]} />
        <${SimNao} nome="Destacar na entrega?" ajuda="Sai numa faixa preta na comanda e no aplicativo do motoboy, para ninguém esquecer. Bom para bebidas." valor=${f.destacar ?? BEBIDA.test(semAcento(f.nome))} mudar=${(v) => m('destacar')(v ? 1 : 0)} />`} />`}
    ${nova && html`<${OferecerOpcoes} a=${a} categoria=${nova} fechar=${() => oferecer(null)} />`}`;
}
