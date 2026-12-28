// AJUSTES > IMPRESSORAS: a do caixa e a de cada lugar que prepara pedidos
import { html, useState, api, recado, Acao, Campo, Lista } from '/base.js';
import { Ficha, Salvar, Liga } from '/paginas/ajustes/comum.js';

const nomeImpressora = (i) => (!i ? 'Nenhuma escolhida' : i.startsWith('rede:') ? `Pela rede: ${i.slice(5)}` : i);
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Manda o teste e acompanha a fila por alguns segundos para dizer se saiu
async function testar(impressora, largura) {
  await api('/impressoes/teste', { impressora, largura: Number(largura) });
  const { lista } = await api('/impressoes');
  const id = lista.find((i) => i.titulo === 'Teste de impressão' && i.impressora === impressora)?.id;
  for (let vez = 0; vez < 12; vez++) {
    const papel = (await api('/impressoes')).lista.find((i) => i.id === id);
    if (papel?.status === 'impressa') return recado('Teste enviado. Veja se o papel saiu.');
    if (papel?.status === 'erro') throw new Error(`O teste não saiu. ${papel.erro}`);
    await espera(700);
  }
  throw new Error('A impressora está demorando. Veja se está ligada e com papel.');
}

// Campos para escolher a impressora (do computador ou pela rede) e o papel
function Escolher({ impressoras, f, m }) {
  const rede = f.impressora.startsWith('rede:');
  const opcoes = [['', 'Nenhuma'], ...impressoras.map((i) => [i, i]), ...(f.impressora && !rede && !impressoras.includes(f.impressora) ? [[f.impressora, `${f.impressora} (não achei agora)`]] : []), ['rede:', 'Impressora ligada na rede (cabo ou Wi-Fi)']];
  return html`<${Lista} nome="Impressora" ajuda=${rede ? '' : 'São as impressoras instaladas no computador principal.'} valor=${rede ? 'rede:' : f.impressora} mudar=${m('impressora')} opcoes=${opcoes} />
    ${rede && html`<${Campo} nome="Endereço da impressora (IP)" ajuda="Quatro números com pontos, como 192.168.0.50. Costuma sair no papel de teste da própria impressora." inputmode="decimal" autocomplete="off" valor=${f.impressora.slice(5)} mudar=${(v) => m('impressora')('rede:' + v.trim().replace(/,/g, '.'))} />`}
    <${Lista} nome="Largura do papel" valor=${f.largura} mudar=${m('largura')} opcoes=${[[80, '80 mm (mais largo)'], [58, '58 mm (mais estreito)']]} />`;
}

const Cartao = ({ nome, sub, impressora, largura, mudar }) => html`<div class="aj-item coluna"><div><h3>${nome}</h3><div class="suave">${sub}</div></div>
  <div><span class=${impressora ? 'forte' : 'etiqueta vermelha'}>${nomeImpressora(impressora)}</span>${impressora && html`<div class="suave">Papel de ${largura} mm</div>`}</div>
  <div class="linha quebra"><button type="button" class="botao claro" style="flex:1 1 8rem" aria-label=${'Mudar impressora: ' + nome} onClick=${mudar}>Mudar</button><${Acao} classe="claro" style="flex:1 1 8rem" disabled=${!impressora} aria-label=${'Imprimir um teste: ' + nome} fazer=${() => testar(impressora, largura)}>Imprimir um teste<//></div></div>`;

export function Impressoras({ a }) {
  const { setores, impressoras } = a.dados, [aberto, abrir] = useState(null); // 'caixa', 'novo' ou o setor
  const item = typeof aberto === 'object' ? aberto : null;
  const caixa = { impressora: a.cfg.impressora_caixa, largura: Number(a.cfg.largura_papel) };
  return html`<h2>Impressoras</h2>
    <div class="aj-dois">
      <${Cartao} nome="Caixa" sub="Conta e comprovante do cliente" ...${caixa} mudar=${() => abrir('caixa')} />
      ${setores.map((s) => html`<${Cartao} key=${s.id} nome=${s.nome} sub="Pedidos para preparar" impressora=${s.impressora} largura=${s.largura} mudar=${() => abrir(s)} />`)}
    </div>
    <button type="button" class="botao claro grande" onClick=${() => abrir('novo')}>Acrescentar um lugar, como Bar</button>
    <p class="suave">Só tem uma impressora? Escolha a mesma em todos. O pedido e a conta saem separados. Para dizer o que sai em cada lugar, abra Cardápio e depois Categorias.</p>
    <${Liga} a=${a} chave="rede_sem_acento" nome="Imprimir sem acentos" ajuda="Só para impressora ligada na rede. Ligue se no papel saírem símbolos estranhos no lugar de ã, ç ou é." />
    <${Salvar} a=${a} />
    ${aberto === 'caixa' && html`<${Ficha} a=${a} titulo="Impressora do caixa" item=${caixa} inicial=${caixa} fechar=${() => abrir(null)} montar=${(f) => ({ ...f, largura: Number(f.largura) })}
      gravar=${(c) => api('/ajustes', { ...(c.impressora !== undefined && { impressora_caixa: c.impressora }), ...(c.largura && { largura_papel: String(c.largura) }) })}
      campos=${(f, m) => html`<${Escolher} impressoras=${impressoras} f=${f} m=${m} />`} />`}
    ${(aberto === 'novo' || item) && html`<${Ficha} a=${a} tabela="setores" titulo=${item ? `Impressora: ${item.nome}` : 'Novo lugar'} item=${item} fechar=${() => abrir(null)}
      inicial=${{ nome: item?.nome || '', impressora: item?.impressora || '', largura: item?.largura || 80 }} montar=${(f) => ({ nome: f.nome.trim(), impressora: f.impressora, largura: Number(f.largura) })}
      apagar=${`As categorias preparadas em ${item?.nome} vão precisar de outro lugar. Escolha em Cardápio, Categorias.`}
      campos=${(f, m) => html`<${Campo} nome="Nome do lugar" ajuda="Exemplo: Cozinha, Bar, Copa." valor=${f.nome} mudar=${m('nome')} maxlength="40" /><${Escolher} impressoras=${impressoras} f=${f} m=${m} />`} />`}`;
}
