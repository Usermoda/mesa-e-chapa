// =====================================================================
// NOTA FISCAL (NFC-e) - PREPARADO, MAS SEM INTEGRAÇÃO
//
// Hoje: ao terminar uma venda, guardamos em "notas_fiscais" uma foto dos
// dados que a nota vai precisar, com a lista do que ainda falta preencher.
// NADA é enviado para a SEFAZ e a venda NUNCA depende disto.
//
// No futuro: para integrar um serviço emissor, crie uma função
//   async (dados) => ({ status, chave_acesso, protocolo, numero, serie, xml, erro })
// e chame fiscal.definirEmissor(suaFuncao). O resto do sistema não muda.
// Os códigos (NCM, CFOP, CSOSN, IBS/CBS...) devem ser informados pelo contador.
// =====================================================================
const { agora } = require('./banco');
const { exigir } = require('./util');

// Código do meio de pagamento usado na nota (campo tPag)
const TPAG = { dinheiro: '01', credito: '03', debito: '04', pix: '17', outro: '99' };

function criarFiscal(banco) {
  let emissor = null;

  function montar(vendaId) {
    const c = banco.config();
    const v = banco.um('SELECT * FROM vendas WHERE id = ?', vendaId);
    const itens = banco.todos(`SELECT i.nome, i.qtd, i.preco, p.ncm, p.cest, p.cfop, p.csosn_cst, p.origem, p.unidade, p.cst_ibscbs, p.cclasstrib
      FROM venda_itens i LEFT JOIN produtos p ON p.id = i.produto_id WHERE i.venda_id = ? AND i.cancelado_em IS NULL ORDER BY i.id`, vendaId);
    const pagamentos = banco.todos(`SELECT f.tipo, f.nome, p.valor, p.troco FROM pagamentos p JOIN formas_pagamento f ON f.id = p.forma_id
      WHERE p.venda_id = ? AND p.estornado_em IS NULL`, vendaId).map((p) => ({ ...p, tpag: TPAG[p.tipo] }));
    if (v.pago_online) pagamentos.push({ tipo: 'outro', nome: v.canal, valor: v.pago_online, troco: 0, tpag: '99' });
    const produtos = itens.reduce((s, i) => s + i.preco * i.qtd, 0);
    const desconto = v.desconto + v.cupom_valor;
    const dados = {
      modelo: '65', emitente: { cnpj: c.cnpj, razao_social: c.razao_social, nome_fantasia: c.nome_restaurante, inscricao_estadual: c.inscricao_estadual,
        regime_tributario: c.regime_tributario, endereco: c.endereco_fiscal, municipio_ibge: c.municipio_ibge, uf: c.uf },
      cpf_consumidor: v.cpf_nota, venda: v.id, data: v.encerrada_em, presenca: v.tipo === 'entrega' ? '4' : '1',
      itens, pagamentos, valores: { produtos, desconto, outras_despesas: v.total + desconto - produtos - v.taxa_entrega, frete: v.taxa_entrega, total: v.total },
    };
    return { dados, falta: faltando(dados) };
  }

  // Diz, em português claro, o que falta para a nota poder ser emitida
  function faltando({ emitente, itens }) {
    const f = [];
    const nomes = { cnpj: 'CNPJ', razao_social: 'Razão social', inscricao_estadual: 'Inscrição estadual', regime_tributario: 'Regime tributário', endereco: 'Endereço fiscal', municipio_ibge: 'Código IBGE da cidade' };
    for (const [k, n] of Object.entries(nomes)) if (!emitente[k]) f.push(`Restaurante: ${n}`);
    for (const i of itens) {
      const x = [!i.ncm && 'NCM', !i.cfop && 'CFOP', !i.csosn_cst && 'CSOSN/CST'].filter(Boolean);
      if (x.length) f.push(`${i.nome}: ${x.join(', ')}`);
    }
    return [...new Set(f)];
  }

  return {
    definirEmissor: (fn) => { emissor = fn; },
    integrado: () => !!emissor,
    // Chamado quando a venda é paga. Um erro aqui não pode atrapalhar o caixa.
    preparar(vendaId) {
      if (banco.config().fiscal_preparar !== '1') return;
      try {
        const m = montar(vendaId);
        banco.executar(`INSERT INTO notas_fiscais (venda_id, dados, erro, em) VALUES (?,?,?,?)
          ON CONFLICT(venda_id) DO NOTHING`, vendaId, JSON.stringify(m.dados), m.falta.join('\n'), agora());
      } catch (e) { console.error('Nota fiscal não preparada:', e); }
    },
    async emitir(vendaId) {
      exigir(emissor, 'A nota fiscal ainda não está integrada. Os dados desta venda já estão guardados.', 409);
      // Remonta os dados: o cadastro pode ter sido completado depois da venda
      const { dados, falta } = montar(vendaId);
      exigir(!falta.length, 'Falta preencher: ' + falta.join('; '));
      const mudou = banco.executar(`UPDATE notas_fiscais SET status = 'enviando', dados = ?, erro = '' WHERE venda_id = ? AND status IN ('preparada','rejeitada')`, JSON.stringify(dados), vendaId);
      exigir(mudou.linhas, 'Esta nota já foi enviada.', 409);
      let r;
      try { r = await emissor(dados); } catch (e) { r = { status: 'rejeitada', erro: String(e.message || e) }; }
      banco.executar('UPDATE notas_fiscais SET status=?, chave_acesso=?, protocolo=?, numero=?, serie=?, xml=?, erro=? WHERE venda_id=?',
        r.status, r.chave_acesso ?? null, r.protocolo ?? null, r.numero ?? null, r.serie ?? null, r.xml ?? null, r.erro ?? '', vendaId);
      return r;
    },
  };
}

module.exports = { criarFiscal };
