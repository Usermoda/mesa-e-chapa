// Telas de matriz e filiais, retaguarda, cadastro da loja e a escolha "principal ou terminal"
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { abrir, SENHAS } = require('./apoio');

const foto = async (p, nome) => { if (process.env.FOTOS && fs.existsSync(process.env.FOTOS)) await p.screenshot({ path: `${process.env.FOTOS}/${nome}.png`, animations: 'disabled' }); };
const botao = (p, nome) => p.getByRole('button', { name: nome, exact: true });
const ir = (p, tela) => p.evaluate((x) => { location.hash = x; }, tela);
// A página nunca rola, nem para o lado, em nenhum tamanho
const medir = async (p, nome) => {
  const antes = p.viewportSize();
  for (const [width, height] of [[1366, 700], [911, 460], [360, 600]]) {
    await p.setViewportSize({ width, height });
    assert.deepEqual(await p.evaluate(() => { const r = document.documentElement; return [r.scrollHeight <= innerHeight, r.scrollWidth <= innerWidth, [...document.querySelectorAll('.tela-meio, dialog, .janela-meio')].filter((x) => x.scrollWidth > x.clientWidth + 1).length]; }), [true, true, 0], `${nome} em ${width}`);
    await foto(p, `${nome}-${width}`);
  }
  await p.setViewportSize(antes);
};

test('matriz cria a filial, a filial cola o código e as vendas aparecem', async (t) => {
  const m = await abrir({}), f = await abrir({}); t.after(m.fechar); t.after(f.fechar); const p = m.pagina, q = f.pagina;
  await ir(p, 'ajustes/lojas'); await p.getByRole('button', { name: /^É a matriz/ }).click(); await p.getByLabel('Nome desta loja').fill('Centro'); await botao(p, 'Salvar').click();
  await botao(p, 'Nova filial').click(); await p.getByLabel('Nome da filial').fill('Praia'); await foto(p, 'filial-nova'); await botao(p, 'Criar o código').click();
  const campo = p.locator('.lojas-codigo'); await campo.waitFor(); await medir(p, 'filial-codigo'); await botao(p, 'Copiar o código').click(); await p.getByText('Código copiado').waitFor();
  const chave = JSON.parse(Buffer.from((await campo.inputValue()).slice(5), 'base64url'))[1], codigo = 'MCF1.' + Buffer.from(JSON.stringify([m.url, chave])).toString('base64url');
  await botao(p, 'Fechar').click(); await p.getByText('Falta colar o código na filial').waitFor(); await medir(p, 'ajustes-matriz');

  await ir(q, 'ajustes/lojas'); await q.getByRole('button', { name: /^É uma filial/ }).click(); await botao(q, 'Salvar').click();
  await q.getByLabel('Código da matriz').fill('errado'); await botao(q, 'Ligar na matriz').click(); await q.getByRole('alert').filter({ hasText: 'não está completo' }).waitFor();
  await q.getByLabel('Código da matriz').fill(codigo); await botao(q, 'Ligar na matriz').click(); await q.getByText('O cardápio vem da matriz.').waitFor(); await medir(q, 'ajustes-filial');
  await ir(q, 'ajustes/cardapio'); await q.getByText(/O cardápio vem da matriz/).waitFor(); assert.equal(await q.locator('.lado').getByRole('button', { name: 'Lojas' }).count(), 0);

  await p.locator('.lado').getByRole('button', { name: /^Lojas/ }).click(); await p.getByRole('button', { name: 'Ver Praia' }).waitFor(); await p.getByText('Mais vendidos em todas as lojas').waitFor(); await medir(p, 'lojas');
  await p.getByRole('button', { name: 'Ver Praia' }).click(); await p.locator('dialog').getByText('Refrigerante lata').first().waitFor(); await medir(p, 'lojas-uma');
  assert.deepEqual([m.erros, f.erros], [[], []]);
});

test('retaguarda: sem telas de venda, abre nos números e o atendente não entra', async (t) => {
  const a = await abrir({}); t.after(a.fechar); const p = a.pagina, menu = p.locator('.lado nav');
  await ir(p, 'ajustes/computadores'); await medir(p, 'ajustes-computadores'); await p.getByRole('button', { name: /^Só retaguarda/ }).click();
  for (const nome of ['Caixa', 'Mesas', 'Delivery', 'Entregas', 'Abrir e fechar']) assert.equal(await menu.getByRole('button', { name: new RegExp('^' + nome) }).count(), 0, nome);
  await p.goto(a.url); await p.getByRole('heading', { name: 'Relatórios' }).waitFor(); await medir(p, 'retaguarda');
  await p.getByRole('button', { name: /^Sair/ }).click(); await p.getByLabel(/^Usuário/).fill('vendedor'); await p.locator('input[autocomplete=current-password]').fill(SENHAS.atendente); await botao(p, 'Entrar').click();
  await p.getByRole('heading', { name: 'Este computador é da retaguarda' }).waitFor(); await medir(p, 'retaguarda-atendente'); await botao(p, 'Sair').click();
  await p.getByLabel(/^Usuário/).waitFor(); await p.goto(a.url + '/?uso=completo'); await p.getByLabel(/^Usuário/).fill('vendedor'); await p.locator('input[autocomplete=current-password]').fill(SENHAS.atendente); await botao(p, 'Entrar').click();
  await menu.getByRole('button', { name: /^Caixa/ }).waitFor(); assert.equal(new URL(p.url()).search, ''); assert.deepEqual(a.erros, []);
});

test('cadastro da loja: guarda o endereço e confere o CEP', async (t) => {
  const a = await abrir({ movimento: false }); t.after(a.fechar); const p = a.pagina;
  await ir(p, 'ajustes/loja'); assert.equal(await p.getByLabel('Rua', { exact: true }).inputValue(), 'Rua do Centro');
  await p.getByLabel('CEP').fill('9000'); await p.getByLabel('Cidade').fill('Porto Exemplo'); await botao(p, 'Salvar').click(); await p.getByText('Faltam 4 números no CEP').first().waitFor();
  await p.getByLabel('CEP').fill('90000000'); assert.equal(await p.getByLabel('CEP').inputValue(), '90000-000'); await p.getByLabel('Estado').selectOption('RS'); await p.getByLabel('Telefone da loja').fill('5133330000'); await medir(p, 'ajustes-loja');
  await botao(p, 'Salvar').click(); await botao(p, 'Tudo salvo').waitFor(); const c = a.servidor.banco.config(); assert.deepEqual([c.loja_cep, c.loja_cidade, c.loja_uf, c.loja_telefone], ['90000000', 'Porto Exemplo', 'RS', '5133330000']); assert.deepEqual(a.erros, []);
});

test('primeira tela: principal ou terminal', async (t) => {
  const principal = await abrir({ movimento: false }); t.after(principal.fechar); let escolhido;
  const a = await abrir({ instalar: false, sistema: { virarTerminal: (x) => { escolhido = x; }, procurarPrincipais: async () => [{ endereco: principal.url, nome: 'Lancheria Exemplo', loja: 'Centro', id: 'x' }] } }); t.after(a.fechar); const p = a.pagina;
  await p.getByRole('heading', { name: 'O que é este computador?' }).waitFor(); await medir(p, 'o-que-e-este-computador');
  await p.getByRole('button', { name: /^É o principal/ }).click(); await p.getByRole('heading', { name: 'Este computador vai guardar tudo' }).waitFor(); await p.reload();
  await p.getByRole('button', { name: /^É um terminal/ }).click(); await p.getByRole('button', { name: /^Lancheria Exemplo, Centro/ }).waitFor(); await medir(p, 'terminal');
  await p.getByLabel('Ou digite o endereço').fill('192.168.0.300'); await botao(p, 'Usar como terminal').click(); await p.getByRole('alert').filter({ hasText: 'Endereço inválido' }).waitFor();
  await p.getByRole('button', { name: /^Lancheria Exemplo, Centro/ }).click(); await botao(p, 'Usar como terminal').click(); await p.getByText('Abrindo as telas do computador principal').waitFor();
  await new Promise((ok) => setTimeout(ok, 500)); assert.deepEqual(escolhido, { endereco: principal.url, id: principal.servidor.banco.config().loja_id, uso: 'retaguarda' }); assert.deepEqual(a.erros, []);
});
