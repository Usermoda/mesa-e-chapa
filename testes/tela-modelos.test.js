// Testa no navegador a tela Ajustes > Modelos de impressão
const test = require('node:test');
const assert = require('node:assert/strict');
const { abrir } = require('./apoio');

const botao = (p, name) => p.getByRole('button', { name, exact: true });
const papel = (p) => p.locator('.mi-papel'), parte = (p, nome) => p.locator('.mi-parte', { has: p.locator('b', { hasText: nome }) });
async function ir(p) { await p.locator('.casca').waitFor(); await p.evaluate(() => { location.hash = 'ajustes/modelos'; }); await papel(p).waitFor(); }

test('modelos: esconde, muda de lugar e de tamanho, desfaz, testa, salva e o papel muda', async () => {
  const a = await abrir({ largura: 1366, altura: 700 }), p = a.pagina; p.setDefaultTimeout(8000);
  try {
    await ir(p); const config = async () => (await a.admin('GET', '/ajustes')).config, primeira = () => papel(p).locator('.mi-pedaco').first().getAttribute('aria-label');
    assert.ok(await botao(p, 'Desfazer').isDisabled()); assert.equal(await primeira(), 'Mudar: Nome do restaurante');
    await parte(p, 'Nome do restaurante').getByRole('switch').click(); assert.equal(await primeira(), 'Mudar: Mesa, balcão ou retirada');
    await botao(p, 'Desfazer').click(); assert.equal(await primeira(), 'Mudar: Nome do restaurante');
    await botao(p, 'Descer: Nome do restaurante').click(); assert.equal(await primeira(), 'Mudar: Mesa, balcão ou retirada');
    // Toca no papel: a lista abre a parte certa, à vista
    await botao(p, 'Mudar: Total').click(); await parte(p, 'Total').getByRole('group', { name: 'Tamanho' }).waitFor(); const caixa = await parte(p, 'Total').boundingBox(); assert.ok(caixa.y > 0 && caixa.y < 600);
    const altura = () => papel(p).locator('[aria-label="Mudar: Total"]').evaluate((e) => e.offsetHeight), antes = await altura(); await parte(p, 'Total').getByRole('button', { name: 'Enorme' }).click(); assert.ok(await altura() > antes);
    // Frase própria: digitar conta como uma mudança só no Desfazer
    await botao(p, 'Acrescentar frase').click(); await p.getByLabel('Escreva a frase').fill('Peça'); await p.getByLabel('Escreva a frase').fill('Peça também pelo telefone'); await papel(p).getByText('Peça também pelo telefone').waitFor();
    await botao(p, 'Desfazer').click(); await papel(p).getByText('Escreva aqui').waitFor(); await p.getByLabel('Escreva a frase').fill('Volte logo');
    await botao(p, 'Mudar: Frase do fim').click(); await p.getByLabel(/^Escreva a frase/).fill('Até a próxima!'); await papel(p).getByText('Até a próxima!').waitFor();
    await botao(p, '58 mm').click(); await papel(p).getByText('Volte logo').waitFor();
    await botao(p, 'Imprimir um teste').click(); await p.getByText('Teste enviado.').waitFor(); assert.equal((await config()).modelo_balcao, '');
    await botao(p, 'Cozinha').last().click(); await botao(p, 'Letra grande').click();
    await botao(p, 'Salvar').click(); await p.locator('.recado', { hasText: 'Salvo' }).waitFor(); await botao(p, 'Tudo salvo').waitFor();
    const c = await config(); assert.equal(c.rodape_cupom, 'Até a próxima!'); assert.match(c.modelo_balcao, /"id":"titulo".*"id":"nome".*"id":"total","on":1,"t":"e".*Volte logo/); assert.ok(c.modelo_cozinha); assert.equal(c.modelo_motoboy, '');
    await botao(p, 'Voltar ao padrão').click(); await botao(p, 'Salvar').click(); await botao(p, 'Tudo salvo').waitFor(); assert.equal((await config()).modelo_cozinha, '');
    await botao(p, 'Voltar aos assuntos').click(); await p.getByText('Nome e mesas').waitFor();
    assert.deepEqual(a.erros, []);
  } finally { await a.fechar(); }
});

test('modelos: o logo colorido vira preto e branco, também o que já estava guardado', async () => {
  const a = await abrir({ largura: 1366, altura: 700 }), p = a.pagina; p.setDefaultTimeout(8000);
  try {
    await ir(p); await botao(p, 'Subir: Nome do restaurante').waitFor(); await parte(p, 'Logo do restaurante').getByRole('switch').click(); await p.getByText('ainda não tem logo').waitFor();
    // Logo de uma versão antiga: só a imagem, amarela com fundo transparente
    const logo = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 400; c.height = 200; const x = c.getContext('2d'); x.fillStyle = '#F2B600'; x.fillRect(0, 0, 200, 200); return c.toDataURL('image/png'); });
    await a.admin('POST', '/ajustes', { logo }); await p.reload(); await ir(p); await parte(p, 'Logo do restaurante').getByRole('switch').click(); await papel(p).locator('[aria-label="Mudar: Logo do restaurante"] svg').waitFor();
    await botao(p, 'Salvar').click(); await botao(p, 'Tudo salvo').waitFor(); const c = (await a.admin('GET', '/ajustes')).config, d = JSON.parse(c.logo_papel);
    assert.deepEqual(Object.values(d).map((x) => [x.l, x.a]), [[176, 88], [240, 120], [304, 152]]);
    const b = Buffer.from(d.n.bits, 'base64'); assert.deepEqual([b[0], b[10], b[11], b[21]], [255, 255, 0, 0]); // metade preta, metade branca
    // Tirar o logo em Restaurante tira do papel também
    await p.evaluate(() => { location.hash = 'ajustes/restaurante'; }); await botao(p, 'Tirar').click(); await botao(p, 'Salvar').click(); await botao(p, 'Tudo salvo').waitFor(); assert.equal((await a.admin('GET', '/ajustes')).config.logo_papel, '');
    assert.deepEqual(a.erros, []);
  } finally { await a.fechar(); }
});

test('modelos: no celular mostra um lado de cada vez, e o papel cabe na tela', async () => {
  const a = await abrir({ largura: 360, altura: 600 }), p = a.pagina; p.setDefaultTimeout(8000);
  try {
    await p.locator('.casca').waitFor(); await p.evaluate(() => { location.hash = 'ajustes/modelos'; }); await p.locator('.mi-lista').waitFor(); assert.ok(!(await papel(p).isVisible()));
    for (const qual of ['Balcão', 'Cozinha', 'Motoboy']) {
      await p.locator('.aj-barra').getByRole('button', { name: qual }).click(); await botao(p, 'Ver o papel').click(); assert.ok(!(await p.locator('.mi-lista').isVisible()));
      const r = await papel(p).boundingBox(); assert.ok(r.x >= 0 && r.x + r.width <= 360, `papel de ${r.width}`);
      assert.ok(await p.locator('.mi-rolo').evaluate((e) => e.scrollWidth <= e.clientWidth)); await botao(p, 'Editar').click();
    }
    await botao(p, 'Ver o papel').click(); await botao(p, 'Mudar: Quanto cobrar e como').click(); await parte(p, 'Quanto cobrar e como').getByRole('group', { name: 'Destaque' }).waitFor(); // tocar no papel volta para a edição
    assert.deepEqual(a.erros, []);
  } finally { await a.fechar(); }
});
