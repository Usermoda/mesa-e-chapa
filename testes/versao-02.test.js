// Confere o que entrou na versão 0.2: banco antigo, fotos, opções por produto e unidades diferentes.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { abrir } = require('./apoio');

const FOTO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const semNavegador = () => abrir({ papel: null });

test('banco da versão 0.1 é atualizado sem perder o cardápio', () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'mesa-')), arquivo = path.join(pasta, 'restaurante.db');
  const fonte = fs.readFileSync(path.join(__dirname, '..', 'servidor', 'banco.js'), 'utf8'), primeira = fonte.split('const MIGRACOES = [\n  `')[1].split('\n  `,')[0];
  const db = new DatabaseSync(arquivo); db.exec(primeira); db.exec("PRAGMA user_version = 1; INSERT INTO categorias (id, nome) VALUES (1, 'Lanches'); INSERT INTO produtos (id, categoria_id, nome, preco) VALUES (1, 1, 'X-Burger', 2800); INSERT INTO opcoes (categoria_id, nome) VALUES (1, 'Sem cebola')"); db.close();
  const { abrirBanco } = require('../servidor/banco'); const banco = abrirBanco(arquivo);
  assert.deepEqual({ ...banco.um('SELECT nome, foto FROM produtos') }, { nome: 'X-Burger', foto: '' }); assert.equal(banco.um('SELECT produto_id FROM opcoes').produto_id, null);
  assert.ok(fs.readdirSync(path.join(pasta, 'copias')).length > 0, 'guarda uma cópia antes de mudar'); banco.fechar(); fs.rmSync(pasta, { recursive: true, force: true });
});

test('foto: grava, entrega, recusa arquivo estranho e apaga', async () => {
  const a = await semNavegador(); const id = (await a.admin('GET', '/cardapio')).produtos[0].id;
  const { foto } = await a.admin('POST', `/produtos/${id}/foto`, { imagem: FOTO });
  assert.equal((await a.admin('GET', '/cardapio')).produtos.find((p) => p.id === id).foto, foto);
  const r = await fetch(`${a.url}/api/produtos/${id}/foto`); assert.equal(r.status, 401); // só para quem entrou
  await assert.rejects(a.admin('POST', `/produtos/${id}/foto`, { imagem: 'data:image/svg+xml;base64,PHN2Zz4=' }), /JPG ou PNG/);
  await a.admin('DELETE', `/produtos/${id}/foto`); assert.equal((await a.admin('GET', '/cardapio')).produtos.find((p) => p.id === id).foto, '');
  await a.fechar();
});

test('opção só de um produto não vale para os outros; observação vai para a cozinha', async () => {
  const a = await semNavegador(); const { produtos } = await a.admin('GET', '/cardapio'), id = (n) => produtos.find((p) => p.nome === n).id;
  const o = await a.admin('POST', '/cadastro/opcoes', { nome: 'Ponto da carne', preco: 0, produto_id: id('X-Bacon') });
  const pedir = (produto, chave) => a.admin('POST', '/mesas/2/pedido', { chave, itens: [{ produto_id: produto, qtd: 1, opcoes: [o.id], obs: 'cortar ao meio' }] });
  await assert.rejects(pedir(id('X-Burger'), 'versao02-errado'), /não existe mais/);
  const v = await pedir(id('X-Bacon'), 'versao02-certo'); assert.equal(v.itens[0].detalhes, 'Ponto da carne, cortar ao meio');
  await a.fechar();
});

test('restaurante parado: só com o caixa fechado e sem contas abertas', async () => {
  const a = await abrir({ papel: null, movimento: false }); assert.equal(a.servidor.parado(-1), true);
  await a.admin('POST', '/caixa/abrir', { valor: 0 }); assert.equal(a.servidor.parado(-1), false); assert.equal(a.servidor.parado(10), false);
  await a.admin('POST', '/caixa/fechar', { contado: 0 }); assert.equal(a.servidor.parado(-1), true); await a.fechar();
});
