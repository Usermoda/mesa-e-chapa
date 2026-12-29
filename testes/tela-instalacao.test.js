// Testes das telas de primeira configuração, entrar e criar senha
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { abrir, SENHAS } = require('./apoio');
const TERMOS = require('../servidor/termos');

// Capturas só quando pedir:  FOTOS=/alguma/pasta node --test ...
const foto = async (p, nome) => { if (process.env.FOTOS && fs.existsSync(process.env.FOTOS)) await p.screenshot({ path: `${process.env.FOTOS}/v2-${nome}.png` }); };
const botao = (p, nome) => p.getByRole('button', { name: nome, exact: true });
const titulo = (p, texto) => p.getByRole('heading', { name: texto }).waitFor();
const alerta = async (p, padrao) => { await p.getByRole('alert').filter({ hasText: padrao }).waitFor(); };
// A página nunca rola, e o botão principal está sempre inteiro dentro da tela
const cabe = async (p, principal) => {
  assert.deepEqual(await p.evaluate(() => { const r = document.documentElement; return [r.scrollHeight <= innerHeight, r.scrollWidth <= innerWidth, [...document.querySelectorAll('.tela-meio, dialog, .janela-meio')].every((x) => x.scrollWidth <= x.clientWidth + 1)]; }), [true, true, true], 'nada pode sobrar para fora da tela');
  if (!principal) return;
  const c = await principal.boundingBox(), t = p.viewportSize();
  assert.ok(c && c.height >= 43 && c.x >= 0 && c.y >= 0 && c.x + c.width <= t.width && c.y + c.height <= t.height, `botão principal fora da tela: ${JSON.stringify([c, t])}`);
};
// [largura, altura, tamanho da letra]
const TAMANHOS = [[1366, 700, 'normal'], [911, 460, 'normal'], [390, 780, 'normal'], [360, 600, 'normal'], [1366, 700, 'enorme'], [911, 460, 'enorme'], [360, 600, 'enorme'], [1920, 1000, 'normal']];
const letra = (p, l) => p.evaluate((x) => { document.documentElement.className = 'letra-' + x; }, l);
const semRolagemLateral = (p) => cabe(p);
// Mede a tela em todos os tamanhos e volta ao tamanho do teste
const medir = async (p, nome, principal) => {
  const antes = p.viewportSize(), classe = await p.evaluate(() => document.documentElement.className);
  for (const [width, height, l] of TAMANHOS) { await p.setViewportSize({ width, height }); await letra(p, l); await cabe(p, principal); await foto(p, `${nome}-${width}${l === 'enorme' ? '-enorme' : ''}`); }
  await p.setViewportSize(antes); await p.evaluate((c) => { document.documentElement.className = c; }, classe);
};
const digitar = async (p, pin) => { for (const x of pin) await botao(p, x).click(); };

for (const [tamanho, largura, altura] of [['grande', 1280, 860], ['pequena', 360, 640]]) {
  test(`instalação completa, tela ${tamanho}`, async (t) => {
    let liberou = 0;
    const a = await abrir({ instalar: false, largura, altura, sistema: { liberarFirewall: async () => { liberou++; } } }); t.after(a.fechar); const p = a.pagina;
    const passo = async (n, texto) => { await titulo(p, texto); await medir(p, `instalacao-${n}`, p.locator('.tela-pe .botao').last()); };
    let envios = 0; p.on('request', (r) => { if (r.url().endsWith('/api/instalar')) envios++; });

    await passo(1, 'Este computador vai guardar tudo'); await botao(p, 'Continuar').click();

    await titulo(p, 'Conte sobre o restaurante'); await botao(p, 'Continuar').click(); await alerta(p, 'Escreva o nome');
    await p.getByLabel('Nome do restaurante').fill('Lancheria Exemplo');
    await p.getByLabel('Quantas mesas?').fill('0'); await botao(p, 'Continuar').click(); await alerta(p, 'de 1 a 300');
    await p.getByLabel('Quantas mesas?').fill('8'); await p.getByRole('alert').waitFor({ state: 'detached' }); await passo(2, 'Conte sobre o restaurante'); await p.keyboard.press('Enter');

    await titulo(p, 'Crie a senha do Admin');
    await p.getByLabel('Senha de 4 a 8 números').fill('12a4'); await botao(p, 'Continuar').click(); await alerta(p, 'sem letras');
    await p.getByLabel('Senha de 4 a 8 números').fill('1234'); await p.getByLabel('Digite a senha de novo').fill('1235');
    await botao(p, 'Continuar').click(); await alerta(p, 'não são iguais'); await passo(3, 'Crie a senha do Admin');
    await p.getByLabel('Digite a senha de novo').fill('1234'); await botao(p, 'Continuar').click();

    await titulo(p, 'Escolha as impressoras');
    await p.getByLabel('Impressora do caixa').selectOption('Térmica Caixa'); await p.getByLabel('Impressora da cozinha').selectOption({ label: 'Impressora na rede' });
    const ip = p.getByLabel('Endereço da impressora (IP)');
    await ip.fill('192.168.0.500'); await botao(p, 'Continuar').click(); await alerta(p, 'impressora da cozinha');
    await ip.fill('192.168.0.50'); await passo(4, 'Escolha as impressoras');

    // Voltar até o começo não perde o que foi digitado
    await botao(p, 'Voltar').click(); assert.equal(await p.getByLabel('Digite a senha de novo').inputValue(), '1234');
    await botao(p, 'Voltar').click(); assert.equal(await p.getByLabel('Nome do restaurante').inputValue(), 'Lancheria Exemplo'); assert.equal(await p.getByLabel('Quantas mesas?').inputValue(), '8');
    await botao(p, 'Continuar').click(); await titulo(p, 'Crie a senha do Admin'); await botao(p, 'Continuar').click();
    assert.equal(await p.getByLabel('Impressora do caixa').inputValue(), 'Térmica Caixa'); assert.equal(await ip.inputValue(), '192.168.0.50');
    await botao(p, 'Continuar').click();

    await passo(5, 'Como quer começar?'); assert.equal(envios, 0);
    await p.getByRole('button', { name: 'Cardápio vazio' }).click(); await p.getByRole('button', { name: 'Cardápio de exemplo' }).click();
    await botao(p, 'Salvar e continuar').click();

    await titulo(p, 'Conecte os celulares');
    const senhas = await p.locator('.instalacao-pin').allTextContents(); assert.equal(senhas.length, 2); for (const s of senhas) assert.match(s, /^\d{4}$/);
    await p.getByText('Elas aparecem só agora').waitFor();
    // QR code, ou o aviso se o computador do teste não tem rede
    await p.getByAltText(/QR code/).or(p.getByText('Este computador está sem rede')).waitFor();
    await passo(6, 'Conecte os celulares');
    await botao(p, 'Liberar os celulares').click(); await p.getByText('os celulares estão liberados').waitFor(); assert.equal(liberou, 1);
    assert.equal(envios, 1);
    const c = a.servidor.banco.config();
    assert.deepEqual([c.nome_restaurante, c.qtd_mesas, c.impressora_caixa], ['Lancheria Exemplo', '8', 'Térmica Caixa']);
    assert.equal(a.servidor.banco.um('SELECT impressora FROM setores').impressora, 'rede:192.168.0.50');
    assert.ok(a.servidor.banco.um('SELECT COUNT(*) AS n FROM produtos').n > 0);

    // Se a página recarregar, as senhas somem e dá para concluir
    await p.reload(); await titulo(p, 'Conecte os celulares'); assert.equal(await p.locator('.instalacao-pin').count(), 0);
    await botao(p, 'Começar a usar').click(); await p.locator('.casca').waitFor(); assert.equal(new URL(p.url()).hash, '');

    // O Garçom entra com a senha provisória
    if (tamanho === 'pequena') await botao(p, 'Mais').click(); // no celular, Sair fica em "Mais"
    await p.getByRole('button', { name: /^Sair/ }).click(); await p.getByRole('button', { name: /Garçom/ }).click();
    await digitar(p, senhas[1]); await botao(p, 'Entrar').click(); await titulo(p, 'Olá, Garçom! Crie a sua senha');
    assert.deepEqual(a.erros, []);
  });
}

test('termos: só continua com o aceite, que fica gravado', async (t) => {
  TERMOS.versao = '1.0'; t.after(() => { TERMOS.versao = null; });
  const a = await abrir({ instalar: false }); t.after(a.fechar); const p = a.pagina;
  await botao(p, 'Continuar').click(); await alerta(p, 'aceita os termos'); await medir(p, 'instalacao-termos', botao(p, 'Continuar'));
  assert.equal(await p.getByRole('link', { name: 'Ler os termos de uso' }).getAttribute('href'), '/termos.html');
  await p.getByLabel('Li e aceito os termos de uso').check(); await botao(p, 'Continuar').click();
  await p.getByLabel('Nome do restaurante').fill('Lancheria Exemplo'); await p.getByLabel('Quantas mesas?').fill('5'); await botao(p, 'Continuar').click();
  await p.getByLabel('Senha de 4 a 8 números').fill('1234'); await p.getByLabel('Digite a senha de novo').fill('1234'); await botao(p, 'Continuar').click();
  await titulo(p, 'Escolha as impressoras'); await botao(p, 'Continuar').click();
  await p.getByRole('button', { name: 'Cardápio vazio' }).click();
  // Se o envio falhar, a tela avisa e deixa tentar de novo
  await p.route('**/api/instalar', (r) => r.abort(), { times: 1 }); await botao(p, 'Salvar e continuar').click(); await alerta(p, 'Sem conexão');
  await botao(p, 'Salvar e continuar').click(); await botao(p, 'Já anotei, começar a usar').click(); await p.locator('.casca').waitFor();
  assert.equal(a.servidor.banco.um('SELECT versao FROM aceites').versao, '1.0'); assert.equal(a.servidor.banco.um('SELECT COUNT(*) AS n FROM produtos').n, 0);
  assert.deepEqual(a.erros, []);
});

test('cópia de segurança e computador errado', async (t) => {
  const a = await abrir({ instalar: false, largura: 360, altura: 640 }); t.after(a.fechar); const p = a.pagina;
  await botao(p, 'Já tenho uma cópia de segurança').click(); await botao(p, 'Trazer os meus dados').click(); await alerta(p, 'Diga onde está');
  await p.getByLabel('Onde está o arquivo?').fill('"/nao/existe.copia"'); await botao(p, 'Trazer os meus dados').click(); await alerta(p, 'Não achei este arquivo'); await medir(p, 'instalacao-copia', botao(p, 'Trazer os meus dados'));
  // O caminho vai sem as aspas do Windows. A resposta é simulada: o banco do teste fica só na memória.
  let enviado; await p.route('**/api/instalar/restaurar', (r) => { enviado = r.request().postDataJSON(); return r.fulfill({ json: { ok: true } }); });
  await p.getByLabel('Senha da cópia').fill('senha-de-teste'); await botao(p, 'Trazer os meus dados').click(); await p.getByText('vai fechar e abrir de novo').waitFor();
  assert.deepEqual(enviado, { arquivo: '/nao/existe.copia', senha: 'senha-de-teste' });

  // Quem abre em outro aparelho é mandado para o computador do caixa
  await p.route('**/api/inicio', async (r) => { const x = await r.fetch(); await r.fulfill({ json: { ...(await x.json()), local: false } }); });
  await p.reload(); await titulo(p, 'Falta preparar o sistema'); assert.equal(await botao(p, 'Continuar').count(), 0); await medir(p, 'instalacao-outro', botao(p, 'Já terminei no computador'));
  assert.deepEqual(a.erros, []);
});

test('entrar: senha errada, espera de 1 minuto e teclado do computador', async (t) => {
  const a = await abrir({ papel: null, movimento: false }); t.after(a.fechar); const p = a.pagina;
  await titulo(p, 'Quem é você?'); await medir(p, 'entrar-quem', p.getByRole('button', { name: /Garçom/ }));
  await p.getByRole('button', { name: /Garçom/ }).click(); await titulo(p, 'Olá, Garçom!');
  assert.ok(await botao(p, 'Entrar').isDisabled());
  await digitar(p, '99'); await botao(p, 'Apagar').click(); await p.getByRole('img', { name: '1 número digitado' }).waitFor(); await digitar(p, '999');
  await botao(p, 'Entrar').click(); await alerta(p, 'Senha errada'); await medir(p, 'entrar-senha', botao(p, 'Entrar'));
  for (let i = 0; i < 4; i++) { const r = p.waitForResponse('**/api/entrar'); await p.keyboard.type('9999'); await p.keyboard.press('Enter'); await r; await p.getByRole('img', { name: '0 números digitados' }).waitFor(); }
  await p.keyboard.type(SENHAS.garcom); await p.keyboard.press('Enter'); await alerta(p, 'Espere 1 minuto');
  // Outra pessoa continua entrando normalmente, misturando toque e teclado
  await botao(p, 'Voltar').click(); await p.getByRole('button', { name: /Admin/ }).click();
  await botao(p, '1').click(); await p.keyboard.type('234'); await p.keyboard.press('Enter');
  await p.locator('.casca').waitFor(); assert.deepEqual(a.erros, []);
});

test('criar senha no primeiro acesso, no celular e com letra enorme', async (t) => {
  const a = await abrir({ papel: null, movimento: false, largura: 360, altura: 640 }); t.after(a.fechar); const p = a.pagina;
  await titulo(p, 'Quem é você?'); await semRolagemLateral(p);
  const { pin } = await a.admin('POST', '/usuarios/3/nova-senha');
  a.servidor.banco.salvarConfig({ letra: 'enorme' }); await p.reload(); await semRolagemLateral(p);
  await p.getByRole('button', { name: /Garçom/ }).click(); await semRolagemLateral(p);
  await digitar(p, pin); await botao(p, 'Entrar').click();
  const criar = () => titulo(p, 'Olá, Garçom! Crie a sua senha'), repetir = () => titulo(p, 'Digite a senha de novo');
  await criar(); await semRolagemLateral(p);
  await digitar(p, '4444'); await botao(p, 'Continuar').click(); await repetir(); await digitar(p, '4445'); await botao(p, 'Salvar minha senha').click();
  await alerta(p, 'não são iguais'); await criar(); await medir(p, 'criar-senha-erro', botao(p, 'Continuar'));
  await digitar(p, pin); await botao(p, 'Continuar').click(); await repetir(); await digitar(p, pin); await botao(p, 'Salvar minha senha').click(); await alerta(p, 'diferente da provisória');
  await criar(); a.servidor.banco.salvarConfig({ letra: 'normal' }); await p.reload(); await criar(); await medir(p, 'criar-senha', botao(p, 'Continuar'));
  await digitar(p, '4444'); await botao(p, 'Continuar').click(); await repetir(); await digitar(p, '4444'); await botao(p, 'Salvar minha senha').click();
  await p.getByText('Senha criada').waitFor(); await repetirSumiu(p);
  assert.equal(a.servidor.banco.um('SELECT trocar_pin FROM funcionarios WHERE id = 3').trocar_pin, 0); assert.deepEqual(a.erros, []);
});
const repetirSumiu = (p) => p.getByRole('heading', { name: 'Digite a senha de novo' }).waitFor({ state: 'detached' });
