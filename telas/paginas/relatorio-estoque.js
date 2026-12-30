// =====================================================================
// RELATÓRIOS > ESTOQUE: quanto gastou em compras, quanto custou o que
// vendeu, quanto sobrou e quanto perdeu. As contas vêm de servidor/estoque.js
// =====================================================================
import { html, reais, Espera } from '/base.js';

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const junto = (t) => t.replaceAll('R$ ', 'R$\u00a0'); // o valor não quebra de linha no meio
const pct = (parte, tudo) => (tudo > 0 ? `${Math.round(parte / tudo * 100)}%` : '');

// O que vai para a planilha. dinheiro(centavos) escreve o valor do jeito que o Excel entende
export function planilhaEstoque(r, dinheiro) {
  const t = r.total, vazio = (v) => (v == null ? 'sem custo' : dinheiro(v));
  return [['Resumo do estoque'], ['Vendeu (só produtos com custo)', dinheiro(t.vendido)], ['Custo do que vendeu', dinheiro(t.custo)], ['Sobrou', dinheiro(t.sobra)], ['Vendeu sem custo cadastrado (fora da conta)', dinheiro(t.sem_custo)],
    ['Compras', dinheiro(t.compras)], ['Compras sem valor informado', t.compras_sem_valor], ['Perdas e faltas', dinheiro(t.perdas)], ['Perdas e faltas sem custo cadastrado', t.perdas_sem_custo], ['Valor do estoque agora', dinheiro(t.estoque)], ['Produtos no estoque sem custo', t.estoque_sem_custo],
    [], ['Produto', 'Quantidade com custo', 'Vendeu', 'Custou', 'Sobrou', 'Quantidade sem custo', 'Vendeu sem custo'], ...r.produtos.map((p) => [p.nome, p.qtd, dinheiro(p.vendido), dinheiro(p.custo), dinheiro(p.sobra), p.qtd_sem, dinheiro(p.sem_custo)]),
    [], ['Compras', 'Quantidade', 'Gastou'], ...r.compras.map((p) => [p.nome, p.qtd, vazio(p.valor)]),
    [], ['Perdas e faltas', 'Quantidade', 'Prejuízo'], ...r.perdas.map((p) => [p.nome, p.qtd, vazio(p.valor)])];
}

export function RelatorioEstoque({ r, erro }) {
  if (!r) return html`<${Espera} erro=${erro} />`;
  const t = r.total, com = r.produtos.filter((p) => p.qtd > 0), sem = r.produtos.filter((p) => p.qtd_sem > 0);
  const numero = (nome, valor, nota) => html`<div class="cartao"><div class="suave">${nome}</div><div class="valor">${valor}</div>${nota && html`<div class="suave">${nota}</div>`}</div>`;
  const linha = (nome, nota, valor) => html`<div key=${nome} class="rel-linha" style="flex-wrap:nowrap"><div class="cresce"><b>${nome}</b><div class="suave" style="font-size:.92rem">${nota}</div></div>${valor}</div>`;
  const gasto = (p) => (p.valor == null ? html`<span class="suave">sem custo</span>` : html`<b class="valor">${reais(p.valor)}</b>`);

  return html`<div class="rel-corpo">
    <div class="rel-numeros rel-dinheiros">
      <div class="cartao rel-principal"><div class="suave">Sobrou nas vendas</div><div class="total valor">${reais(t.sobra)}</div><div class="suave">${com.length ? `${pct(t.sobra, t.vendido) && `${pct(t.sobra, t.vendido)} do que vendeu. `}Sem descontar luz, gás, taxas e salários.` : 'Nenhuma venda com custo neste período.'}</div></div>
      ${numero('Vendeu', reais(t.vendido), t.sem_custo > 0 ? `Fora ${reais(t.sem_custo)} sem custo` : '')}${numero('Custo do que vendeu', reais(t.custo))}${numero('Compras', reais(t.compras), t.compras_sem_valor > 0 ? plural(t.compras_sem_valor, 'entrada sem valor', 'entradas sem valor') : '')}
      ${numero('Perdas e faltas', reais(t.perdas), t.perdas_sem_custo > 0 ? `${t.perdas_sem_custo} sem custo` : '')}${numero('Valor do estoque agora', reais(t.estoque), t.estoque_sem_custo > 0 ? plural(t.estoque_sem_custo, 'produto sem custo', 'produtos sem custo') : '')}</div>
    <div class="rel-grade">
      <div class="rel-coluna"><section class="cartao rel-cheio"><h2>Quanto sobrou por produto</h2><div class="rel-lista">
        ${com.map((p) => linha(p.nome, junto(`${p.qtd} por ${reais(p.vendido)}, custou ${reais(p.custo)}`), html`<span class="valor" style=${`text-align:right${p.sobra < 0 ? ';color:var(--vermelho)' : ''}`}><b>${reais(p.sobra)}</b><div class="suave" style="font-size:.92rem">${pct(p.sobra, p.vendido)}</div></span>`))}
        ${!com.length && html`<p class="suave" style="padding-top:.5rem">Nenhuma venda com custo neste período.</p>`}</div></section></div>
      <div class="rel-coluna">
        <section class="cartao"><h2>Compras</h2><div class="rel-lista">${r.compras.map((p) => linha(p.nome, plural(p.qtd, 'unidade', 'unidades'), gasto(p)))}${!r.compras.length && html`<p class="suave" style="padding-top:.5rem">Nenhuma mercadoria chegou neste período.</p>`}</div></section>
        <section class="cartao"><h2>Perdas e faltas</h2><div class="rel-lista">${r.perdas.map((p) => linha(p.nome, plural(p.qtd, 'unidade', 'unidades'), gasto(p)))}${!r.perdas.length && html`<p class="suave" style="padding-top:.5rem">Nada perdido neste período.</p>`}</div></section></div>
      <div class="rel-coluna"><section class="cartao rel-cheio"><h2>Vendidos sem custo</h2><div class="rel-lista">
        ${sem.length > 0 && html`<p class="suave" style="padding:.5rem 0">Ficam fora da conta. Ponha o custo na tela Estoque ou em Ajustes, no Cardápio: ele vale para as próximas vendas.</p>`}
        ${sem.map((p) => linha(p.nome, plural(p.qtd_sem, 'vendido', 'vendidos'), html`<b class="valor">${reais(p.sem_custo)}</b>`))}
        ${!sem.length && html`<p class="suave" style="padding-top:.5rem">Tudo o que vendeu tinha custo.</p>`}</div></section></div>
    </div></div>`;
}
