// Cardápio em PDF: o que entra na folha, quem pode pedir e o botão em Ajustes
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { abrir } = require('./apoio');
const { montarCardapio } = require('../servidor/cardapio-pdf');

const LOJA = { nome: 'Bar <b> & Cia', cor: '#FFE08A', whatsapp: '51900000000', horarios: [{ dias: 'Todos os dias', horas: '18:00 às 23:00' }],
  categorias: [{ id: 1, nome: 'Lanches' }, { id: 2, nome: 'Vazia' }], produtos: [{ id: 7, categoria_id: 1, nome: 'X-"Tudo"', descricao: '<script>', preco: 123456 }],
  opcoes: [{ categoria_id: 1, produto_id: null, nome: 'Bacon', preco: 500 }, { categoria_id: 1, produto_id: null, nome: 'Sem cebola', preco: 0 }, { categoria_id: 1, produto_id: 7, nome: 'Ovo', preco: 300 }] };

test('a folha: textos protegidos, só adicionais pagos, sem categoria vazia', () => {
  const h = montarCardapio({ loja: LOJA, logo: '', fotos: {}, letra: Buffer.from('x'), endereco: '', quando: '30/12/2026' });
  assert.ok(!h.includes('<script>') && !h.includes('Bar <b>')); assert.match(h, /X-&quot;Tudo&quot;<\/span><span>R\$ 1\.234,56/);
  assert.match(h, /Bacon \+ R\$ 5,00/); assert.match(h, /Ovo \+ R\$ 3,00/); assert.ok(!h.includes('Sem cebola') && !h.includes('Vazia') && !h.includes('Peça pelo celular'));
  assert.match(h, /color: #17211C; border-radius/); assert.match(h, /Cardápio de 30\/12\/2026/); assert.match(h, /18:00 às 23:00/);
});

for (const [largura, altura] of [[360, 640], [1366, 700]]) test(`Ajustes: baixa o cardápio com o que está disponível (${largura}x${altura})`, async (t) => {
  let folha = ''; const sistema = { pdf: async (h) => { folha = h; return Buffer.from('%PDF-teste'); } };
  const a = await abrir({ largura, altura, sistema }); t.after(a.fechar); const p = a.pagina; p.setDefaultTimeout(8000);
  const { produtos } = await a.admin('GET', '/cardapio'), id = (n) => produtos.find((x) => x.nome === n).id;
  await a.admin('POST', `/cadastro/produtos/${id('Pudim')}`, { disponivel: false }); await a.admin('POST', `/cadastro/produtos/${id('Sorvete')}`, { online: false });
  await a.admin('POST', `/estoque/${id('Refrigerante lata')}`, { chave: 'pdf-estoque-1', tipo: 'contagem', qtd: 0, motivo: 'Contagem' }); await a.admin('POST', '/ajustes', { estoque_bloquear: '1' });
  await p.evaluate(() => { location.hash = 'ajustes/online'; }); const botao = p.getByRole('button', { name: 'Baixar o cardápio em PDF' });
  await botao.scrollIntoViewIfNeeded(); if (process.env.CAPTURAS) await p.screenshot({ path: `${process.env.CAPTURAS}/pdf-ajustes-${largura}.png` });
  const [arquivo] = await Promise.all([p.waitForEvent('download'), botao.click()]);
  assert.match(arquivo.suggestedFilename(), /^Cardapio Lancheria Exemplo \d\d-\d\d-\d{4}\.pdf$/);
  assert.match(folha, /X-Burger/); assert.ok(!folha.includes('Pudim') && !folha.includes('Refrigerante lata') && !folha.includes('Sorvete') && !folha.includes('<h2>Doces'));
  assert.deepEqual(a.erros, []);
});

test('sem o programa instalado explica, e quem não entrou não baixa', async (t) => {
  const a = await abrir({ movimento: false }); t.after(a.fechar);
  await assert.rejects(a.admin('GET', '/cardapio-online/pdf'), /programa instalado/);
  assert.equal((await fetch(a.url + '/api/cardapio-online/pdf')).status, 401);
});
