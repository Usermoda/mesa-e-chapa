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
const entrar = async (p, usuario, senha) => { await p.getByLabel(/^Usuário/).fill(usuario); await p.locator('.entrar-campos input[autocomplete=current-password]').fill(senha); await botao(p, 'Entrar').click(); };
const senhas2 = async (p, s1, s2) => { const c = p.locator('input[autocomplete=new-password]'); await c.nth(0).fill(s1); await c.nth(1).fill(s2); };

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
    await p.getByLabel('Quantas mesas?').fill('8'); await botao(p, 'Continuar').click(); await alerta(p, 'Escreva a rua'); await p.getByLabel('Rua', { exact: true }).fill('Rua do Centro'); await botao(p, 'Continuar').click(); await alerta(p, 'Escreva o número');
    await p.getByLabel('Número', { exact: true }).fill('10'); await p.getByLabel('Bairro', { exact: true }).fill('Centro'); await botao(p, 'Continuar').click(); await alerta(p, 'Escreva a cidade'); await p.getByLabel('Cidade').fill('Porto Exemplo'); await botao(p, 'Continuar').click(); await alerta(p, 'Escolha o estado'); await p.getByLabel('Estado').selectOption('RS');
    await botao(p, 'Sim, esta é a matriz').click(); await botao(p, 'Continuar').click(); await alerta(p, 'nome desta loja'); await p.getByLabel('Nome desta loja').fill('Centro'); await p.getByLabel('CEP').fill('90000000'); await p.getByLabel('Telefone da loja').fill('5133330000'); await p.getByRole('alert').waitFor({ state: 'detached' }); await passo(2, 'Conte sobre o restaurante'); await p.keyboard.press('Enter');

    await titulo(p, 'Crie o acesso do Admin'); assert.equal(await p.getByLabel(/^Usuário/).inputValue(), 'admin'); await p.getByLabel(/^Usuário/).fill('Dona Exemplo');
    await senhas2(p, '1234', '1234'); await botao(p, 'Continuar').click(); await alerta(p, 'pelo menos 8');
    await senhas2(p, 'panelaazul', 'panelaazul'); await botao(p, 'Continuar').click(); await alerta(p, 'Misture');
    await senhas2(p, 'panela azul 11', 'panela azul 12');
    await botao(p, 'Continuar').click(); await alerta(p, 'não são iguais'); await passo(3, 'Crie o acesso do Admin');
    await senhas2(p, 'panela azul 11', 'panela azul 11'); await botao(p, 'Continuar').click();

    await titulo(p, 'Escolha as impressoras');
    await p.getByLabel('Impressora do caixa').selectOption('Térmica Caixa'); await p.getByLabel('Impressora da cozinha').selectOption({ label: 'Impressora na rede' });
    const ip = p.getByLabel('Endereço da impressora (IP)');
    await ip.fill('192.168.0.500'); await botao(p, 'Continuar').click(); await alerta(p, 'impressora da cozinha');
    await ip.fill('192.168.0.50'); await passo(4, 'Escolha as impressoras');

    // Voltar até o começo não perde o que foi digitado
    await botao(p, 'Voltar').click(); assert.equal(await p.locator('input[autocomplete=new-password]').nth(1).inputValue(), 'panela azul 11');
    await botao(p, 'Voltar').click(); assert.equal(await p.getByLabel('Nome do restaurante').inputValue(), 'Lancheria Exemplo'); assert.equal(await p.getByLabel('Quantas mesas?').inputValue(), '8');
    await botao(p, 'Continuar').click(); await titulo(p, 'Crie o acesso do Admin'); await botao(p, 'Continuar').click();
    assert.equal(await p.getByLabel('Impressora do caixa').inputValue(), 'Térmica Caixa'); assert.equal(await ip.inputValue(), '192.168.0.50');
    await botao(p, 'Continuar').click();

    await passo(5, 'Como quer começar?'); assert.equal(envios, 0);
    await p.getByRole('button', { name: 'Cardápio vazio' }).click(); await p.getByRole('button', { name: 'Cardápio de exemplo' }).click();
    await botao(p, 'Salvar e continuar').click();

    await titulo(p, 'Conecte os celulares');
    const senhas = await p.locator('.instalacao-pin').allTextContents(); assert.equal(senhas.length, 2); for (const s of senhas) assert.match(s, /^\d{6}$/);
    await p.getByText('Elas aparecem só agora').waitFor();
    // QR code, ou o aviso se o computador do teste não tem rede
    await p.getByAltText(/QR code/).or(p.getByText('Este computador está sem rede')).waitFor();
    await passo(6, 'Conecte os celulares');
    await botao(p, 'Liberar os celulares').click(); await p.getByText('os celulares estão liberados').waitFor(); assert.equal(liberou, 1);
    assert.equal(envios, 1);
    const c = a.servidor.banco.config();
    assert.deepEqual([c.nome_restaurante, c.qtd_mesas, c.impressora_caixa, c.origem_rua, c.origem_numero, c.origem_bairro, c.loja_cidade, c.loja_uf, c.loja_cep, c.loja_telefone, c.tipo_loja, c.nome_loja], ['Lancheria Exemplo', '8', 'Térmica Caixa', 'Rua do Centro', '10', 'Centro', 'Porto Exemplo', 'RS', '90000000', '5133330000', 'matriz', 'Centro']);
    assert.equal(a.servidor.banco.um('SELECT impressora FROM setores').impressora, 'rede:192.168.0.50');
    assert.ok(a.servidor.banco.um('SELECT COUNT(*) AS n FROM produtos').n > 0);

    // Se a página recarregar, as senhas somem e dá para concluir
    await p.reload(); await titulo(p, 'Conecte os celulares'); assert.equal(await p.locator('.instalacao-pin').count(), 0);
    await botao(p, 'Começar a usar').click(); await p.locator('.casca').waitFor(); assert.equal(new URL(p.url()).hash, '');

    // O Garçom entra com a senha provisória
    if (tamanho === 'pequena') await botao(p, 'Mais').click(); // no celular, Sair fica em "Mais"
    await p.getByRole('button', { name: /^Sair/ }).click();
    await entrar(p, 'Garçom', senhas[1]); await titulo(p, 'Olá, Garçom! Crie o seu acesso');
    assert.equal(a.servidor.banco.um('SELECT usuario FROM funcionarios WHERE id = 1').usuario, 'dona.exemplo');
    assert.deepEqual(a.erros, []);
  });
}

test('termos: só continua com o aceite, que fica gravado', async (t) => {
  TERMOS.versao = '1.0'; t.after(() => { TERMOS.versao = null; });
  const a = await abrir({ instalar: false }); t.after(a.fechar); const p = a.pagina;
  await botao(p, 'Continuar').click(); await alerta(p, 'aceita os termos'); await medir(p, 'instalacao-termos', botao(p, 'Continuar'));
  assert.equal(await p.getByRole('link', { name: 'Ler os termos de uso' }).getAttribute('href'), '/termos.html');
  await p.getByLabel('Li e aceito os termos de uso').check(); await botao(p, 'Continuar').click();
  await p.getByLabel('Nome do restaurante').fill('Lancheria Exemplo'); await p.getByLabel('Quantas mesas?').fill('5'); await p.getByLabel('Rua', { exact: true }).fill('Rua do Centro'); await p.getByLabel('Número', { exact: true }).fill('10'); await p.getByLabel('Bairro', { exact: true }).fill('Centro'); await p.getByLabel('Cidade').fill('Porto Exemplo'); await p.getByLabel('Estado').selectOption('RS'); await botao(p, 'Continuar').click();
  await senhas2(p, 'panela azul 11', 'panela azul 11'); await botao(p, 'Continuar').click();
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

test('entrar: usuário e senha, espera de 1 minuto e a lista de nomes não aparece', async (t) => {
  const a = await abrir({ papel: null, movimento: false }); t.after(a.fechar); const p = a.pagina;
  await titulo(p, 'Entrar'); await medir(p, 'entrar', botao(p, 'Entrar')); assert.equal(await p.getByText('Vendedor').count(), 0);
  await botao(p, 'Entrar').click(); await alerta(p, 'Digite o seu usuário');
  await p.getByLabel(/^Usuário/).fill('garcom'); await botao(p, 'Entrar').click(); await alerta(p, 'Digite a sua senha');
  for (let i = 0; i < 5; i++) { const r = p.waitForResponse('**/api/entrar'); await entrar(p, 'garcom', 'errada'); await r; await botao(p, 'Entrar').waitFor(); }
  await alerta(p, 'senha errados'); await medir(p, 'entrar-errado', botao(p, 'Entrar'));
  await entrar(p, 'garcom', SENHAS.garcom); await alerta(p, 'Espere 1 minuto');
  // Mostrar a senha
  const senha = p.locator('input[autocomplete=current-password]'); await senha.fill('panela'); await botao(p, 'Mostrar: Senha').click(); assert.equal(await senha.getAttribute('type'), 'text'); await botao(p, 'Esconder: Senha').click();
  // Outra pessoa continua entrando normalmente, e a tecla Enter serve
  await p.getByLabel(/^Usuário/).fill(' ADMIN '); await senha.fill(SENHAS.admin); await p.keyboard.press('Enter');
  await p.locator('.casca').waitFor();
  // O aparelho lembra o usuário, nunca a senha
  await p.getByRole('button', { name: /^Sair/ }).click(); await titulo(p, 'Entrar'); assert.equal(await p.getByLabel(/^Usuário/).inputValue(), 'ADMIN'); assert.equal(await senha.inputValue(), '');
  assert.deepEqual(a.erros, []);
});

test('criar o acesso no primeiro uso, no celular e com letra enorme', async (t) => {
  const a = await abrir({ papel: null, movimento: false, largura: 360, altura: 640 }); t.after(a.fechar); const p = a.pagina;
  const { senha } = await a.admin('POST', '/usuarios/3/nova-senha');
  a.servidor.banco.salvarConfig({ letra: 'enorme' }); await p.reload(); await titulo(p, 'Entrar'); await cabe(p, botao(p, 'Entrar'));
  await entrar(p, 'garcom', senha); const salvar = botao(p, 'Salvar e entrar');
  await titulo(p, 'Olá, Garçom! Crie o seu acesso'); await cabe(p, salvar); assert.equal(await p.getByLabel(/^Usuário/).inputValue(), 'garcom');
  await senhas2(p, senha + '78', senha + '78'); await salvar.click(); await alerta(p, 'Misture');
  await senhas2(p, 'panela azul 1', 'panela azul 2'); await salvar.click(); await alerta(p, 'não são iguais'); await medir(p, 'criar-acesso', salvar);
  await senhas2(p, 'garcom123', 'garcom123'); await salvar.click(); await alerta(p, 'fácil de adivinhar');
  await p.getByLabel(/^Usuário/).fill('admin'); await senhas2(p, 'panela azul 1', 'panela azul 1'); await salvar.click(); await alerta(p, 'já existe');
  await p.getByLabel(/^Usuário/).fill('Beto'); await salvar.click(); await p.getByText('Pronto. Na próxima vez').waitFor(); await p.locator('.entrar').waitFor({ state: 'detached' });
  const f = a.servidor.banco.um('SELECT usuario, trocar_pin FROM funcionarios WHERE id = 3'); assert.deepEqual({ ...f }, { usuario: 'beto', trocar_pin: 0 }); assert.deepEqual(a.erros, []);
});
