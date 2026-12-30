// Testa no navegador a tela Ajustes
const test = require('node:test');
const assert = require('node:assert/strict');
const { abrir, SENHAS } = require('./apoio');

// Fotos das telas, só quando a variável FOTOS diz em que pasta guardar
const foto = async (p, nome) => { if (process.env.FOTOS) { await p.waitForTimeout(150); await p.screenshot({ path: `${process.env.FOTOS}/v2-${nome}.png` }); } };
// A página nunca rola: nem para o lado, nem para baixo. Só o meio (.tela-meio, .janela-meio) rola, e nunca para o lado.
const semRolagem = async (p, onde) => assert.deepEqual(await p.evaluate(() => {
  const d = document.documentElement, ruins = [];
  if (d.scrollWidth > innerWidth || d.scrollHeight > innerHeight) ruins.push('página');
  for (const e of document.querySelectorAll('.aj-corpo, .aj-menu, .tela-topo, .tela-meio, .tela-pe, .aj-barra, .mi-lista, .mi-mostra, .mi-rolo, .mi-parte, .cartao, dialog, .janela-meio, .janela-pe, .botao')) if (e.getClientRects().length && e.scrollWidth > e.clientWidth + 1) ruins.push(e.className || e.tagName);
  for (const e of document.querySelectorAll('.aj-corpo > .tela-topo .botao, .aj-corpo > .tela-pe .botao, .janela-pe .botao')) { const r = e.getBoundingClientRect(); if (r.width && (r.bottom > innerHeight || r.top < 0 || r.right > innerWidth)) ruins.push('fora da tela: ' + e.textContent); }
  for (const e of document.querySelectorAll('.aj-corpo h2')) if (e.offsetHeight > 70) ruins.push('título espremido');
  return ruins;
}), [], `rolagem ou corte em ${onde}`);
const ir = async (p, t) => { await p.locator('.casca').waitFor(); await p.evaluate((x) => { location.hash = x; }, t); };
const botao = (p, name, exact = true) => p.getByRole('button', { name, exact });
const salvo = (p) => p.locator('.recado', { hasText: 'Salvo' }).waitFor();
const menuAjustes = (p) => p.getByRole('navigation', { name: 'Assuntos dos ajustes' });
const janela = (p) => p.locator('dialog').last();
// Um gestor já com a senha criada
async function gestor(a, contexto) {
  const { usuario, senha } = await a.admin('POST', '/usuarios', { nome: 'Gestora Exemplo', papel: 'gestor' });
  const pedir = (rota, data) => contexto.request.post(a.url + '/api' + rota, { data });
  assert.ok((await pedir('/entrar', { usuario, senha })).ok()); assert.ok((await pedir('/minha-senha', { senha: 'panela azul 44' })).ok());
}

test('restaurante: salva só o que mudou, guarda o que falta salvar e mostra erro', async () => {
  const a = await abrir(), p = a.pagina; p.setDefaultTimeout(8000);
  try {
    await ir(p, 'ajustes'); await p.getByText('Nome e mesas').waitFor(); await foto(p, 'ajustes-restaurante');
    assert.ok(await botao(p, 'Tudo salvo').isDisabled());
    await p.getByLabel('Nome do restaurante').fill('Cantina Exemplo'); await botao(p, 'Azul').click();
    const png = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 1600; c.height = 900; const x = c.getContext('2d'), d = x.createImageData(1600, 900); for (let i = 0; i < d.data.length; i++) d.data[i] = Math.random() * 255; x.putImageData(d, 0, 0); return c.toDataURL('image/png').split(',')[1]; });
    await p.locator('input[type=file]').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    await p.getByAltText('Logo do restaurante').waitFor({ timeout: 15000 });
    // Trocar de assunto e uma mudança de outra pessoa não apagam o que foi digitado
    await menuAjustes(p).getByRole('button', { name: 'Caixa' }).click(); await p.getByText('Taxa e desconto').waitFor(); await menuAjustes(p).getByText('Falta salvar').waitFor();
    await a.admin('POST', '/ajustes', { rodape_cupom: 'Volte sempre' }); await p.waitForTimeout(300);
    await ir(p, 'ajustes/restaurante'); assert.equal(await p.getByLabel('Nome do restaurante').inputValue(), 'Cantina Exemplo');
    const pedido = p.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/api/ajustes'));
    await botao(p, 'Salvar').click(); assert.deepEqual(Object.keys((await pedido).postDataJSON()).sort(), ['cor', 'logo', 'logo_papel', 'nome_restaurante']);
    await salvo(p); await p.locator('.lado .marca', { hasText: 'Cantina Exemplo' }).waitFor();
    const c = (await a.admin('GET', '/ajustes')).config; assert.equal(c.cor, '#123E7C'); assert.ok(c.logo.length < 700_000 && c.logo.startsWith('data:image/png')); assert.equal(c.rodape_cupom, 'Volte sempre');
    await p.getByLabel('Quantas mesas?').fill('0'); await botao(p, 'Salvar').click(); await p.getByText('Mesas: use um número de 1 a 300.').waitFor();
    // Caixa: dinheiro digitado com vírgula
    await ir(p, 'ajustes/caixa'); await foto(p, 'ajustes-caixa');
    await p.getByLabel('Avisar para retirar dinheiro acima de').fill('abc'); await botao(p, 'Salvar').click(); await p.getByText('digite um valor, como 500,00').waitFor();
    await p.getByLabel('Avisar para retirar dinheiro acima de').fill('1.250,50'); await p.getByRole('group', { name: 'Perguntar o dinheiro inicial' }).getByRole('button', { name: 'Não' }).click();
    await botao(p, 'Salvar').click(); await salvo(p); await botao(p, 'Tudo salvo').waitFor();
    assert.equal(await p.getByLabel('Avisar para retirar dinheiro acima de').inputValue(), '1250,50');
    const d = (await a.admin('GET', '/ajustes')).config; assert.equal(d.avisar_retirada, '125050'); assert.equal(d.pedir_inicial, '0'); assert.equal(d.qtd_mesas, '12');
    assert.deepEqual(a.erros, []);
  } finally { await a.fechar(); }
});

test('cardápio, bairros, formas e impressoras', async () => {
  const a = await abrir(), p = a.pagina; p.setDefaultTimeout(8000);
  try {
    await ir(p, 'ajustes/cardapio'); await botao(p, 'Novo produto').click();
    await janela(p).getByLabel(/^Nome/).fill('X-Teste'); await botao(p, 'Salvar').click(); await janela(p).getByText('Preço: digite um valor').waitFor();
    await p.getByLabel('Preço (R$)').fill('25,90'); await p.getByRole('group', { name: 'Controlar o estoque?' }).getByRole('button', { name: 'Sim' }).click(); await p.getByLabel('Avisar quando chegar em').fill('3');
    await p.getByText('Dados para nota fiscal e aplicativos').click(); await p.getByLabel('NCM').fill('12'); await botao(p, 'Salvar').click(); await janela(p).getByText('NCM inválido.').waitFor(); await foto(p, 'ajustes-produto');
    await p.getByLabel('NCM').fill('21069090'); await botao(p, 'Salvar').click(); await salvo(p);
    let x = (await a.admin('GET', '/ajustes')).produtos.find((y) => y.nome === 'X-Teste'); assert.equal(x.preco, 2590); assert.equal(x.estoque_minimo, 3); assert.equal(x.ncm, '21069090'); assert.equal(x.origem, '0');
    await p.getByRole('button', { name: /^X-Teste: tem hoje/ }).click(); await p.getByRole('button', { name: /^X-Teste: em falta/ }).waitFor(); await foto(p, 'ajustes-cardapio');
    await botao(p, 'Mudar X-Teste').click(); await botao(p, 'Apagar').click(); await janela(p).getByRole('button', { name: 'Apagar', exact: true }).click(); await p.locator('.recado', { hasText: 'Apagado' }).waitFor();
    x = (await a.admin('GET', '/ajustes')).produtos.find((y) => y.nome === 'X-Teste'); assert.equal(x, undefined);

    await botao(p, 'Categorias').click(); await botao(p, 'Descer Lanches').click(); await p.waitForFunction(() => document.querySelector('.aj-categoria .forte').textContent === 'Pratos'); await foto(p, 'ajustes-categorias');
    assert.deepEqual((await a.admin('GET', '/cardapio')).categorias.map((c) => c.nome), ['Pratos', 'Lanches', 'Bebidas', 'Doces']);
    // Erro do servidor aparece dentro da janela
    await botao(p, 'Mudar Doces').click(); await botao(p, 'Apagar').click(); await janela(p).getByRole('button', { name: 'Apagar', exact: true }).click(); await p.locator('dialog .aviso.erro', { hasText: 'ainda tem produtos' }).waitFor(); await foto(p, 'ajustes-erro-janela'); await botao(p, 'Fechar').click();
    await botao(p, 'Opções').click(); await botao(p, 'Criar opção em Doces').click(); await janela(p).getByLabel(/^Nome/).fill('Chantilly extra'); await p.getByLabel('Quanto cobra a mais?').fill('3'); await botao(p, 'Salvar').click(); await p.getByText('Chantilly extra + R$ 3,00').waitFor(); await foto(p, 'ajustes-opcoes');

    await ir(p, 'ajustes/bairros'); await botao(p, 'Novo bairro').click(); await p.getByLabel('Nome do bairro').fill('Jardim Exemplo'); await p.getByLabel('Taxa de entrega').fill('7,5'); await botao(p, 'Salvar').click(); await p.waitForFunction(() => document.querySelector('[aria-label="Taxa de Jardim Exemplo"]')?.value === '7,50'); await foto(p, 'ajustes-bairros');
    await ir(p, 'ajustes/formas'); await botao(p, 'Nova forma').click(); await janela(p).getByLabel(/^Nome/).fill('Vale'); await p.getByLabel('Que tipo é?').selectOption('outro'); await botao(p, 'Salvar').click(); await botao(p, 'Mudar Vale').waitFor(); await foto(p, 'ajustes-formas');

    await ir(p, 'ajustes/impressoras'); await botao(p, 'Imprimir um teste: Caixa').click(); await p.getByText('Teste enviado.').waitFor();
    await botao(p, 'Novo lugar').click(); await p.getByLabel('Nome do lugar').fill('Bar'); await janela(p).getByLabel(/^Impressora/).selectOption('rede:'); await p.getByLabel('Endereço da impressora').fill('192.168'); await botao(p, 'Salvar').click();
    await janela(p).getByText('Endereço da impressora inválido').waitFor(); await foto(p, 'ajustes-bar'); await p.getByLabel('Endereço da impressora').fill('127.0.0.1'); await botao(p, 'Salvar').click(); await p.getByText('Pela rede: 127.0.0.1').waitFor();
    await botao(p, 'Imprimir um teste: Bar').click(); await p.getByText('O teste não saiu.').waitFor(); await foto(p, 'ajustes-impressoras');
    await botao(p, 'Mudar impressora: Caixa').click(); await p.getByLabel('Largura do papel').selectOption('58'); await botao(p, 'Salvar').click(); await p.getByText('Papel de 58 mm').waitFor();
    assert.equal((await a.admin('GET', '/ajustes')).config.largura_papel, '58');
    assert.deepEqual(a.erros, []);
  } finally { await a.fechar(); }
});

test('só do Admin: usuários, aplicativos, nota, cópia e sobre', async () => {
  let pasta = ''; const a = await abrir({ sistema: { escolherPasta: async () => pasta } }), p = a.pagina; p.setDefaultTimeout(8000);
  try {
    await ir(p, 'ajustes/usuarios'); await botao(p, 'Novo usuário').click(); await botao(p, 'Salvar').click(); await janela(p).getByText('Preencha: Nome.').waitFor();
    await janela(p).getByLabel(/^Nome/).fill('Pessoa Exemplo'); await p.getByLabel('Tipo').selectOption('gestor'); await botao(p, 'Salvar').click(); await p.getByText('Esta senha aparece só agora').waitFor();
    const pin = await p.locator('dialog .total').textContent(); assert.match(pin, /^\d{6}$/); await foto(p, 'ajustes-senha-provisoria'); await botao(p, 'Já anotei').click(); assert.equal(await p.getByText(pin, { exact: true }).count(), 0);
    await botao(p, 'Mudar Garçom').click(); await botao(p, 'Esqueceu a senha: criar outra').click(); await janela(p).getByRole('button', { name: 'Criar outra senha' }).click(); await p.getByText('Senha de Garçom').waitFor(); await botao(p, 'Já anotei').click();
    await botao(p, 'Mudar Pessoa Exemplo').click(); await botao(p, 'Apagar').click(); await janela(p).getByRole('button', { name: 'Apagar', exact: true }).click(); await p.locator('.recado', { hasText: 'Apagado' }).waitFor(); assert.equal(await p.getByText('Pessoa Exemplo').count(), 0); await foto(p, 'ajustes-usuarios');
    await botao(p, 'Mudar Admin').click(); await janela(p).getByLabel(/^Nome/).fill('Dona Exemplo'); await botao(p, 'Salvar').click(); await p.getByRole('button', { name: /^Sair\. Você é Dona Exemplo/ }).waitFor();

    await ir(p, 'ajustes/aplicativos'); await botao(p, 'Configurar iFood').click(); await p.getByLabel('Client ID').fill('valor-inventado'); await p.getByRole('group', { name: 'Receber pedidos do iFood?' }).getByRole('button', { name: 'Sim' }).click(); await botao(p, 'Salvar').click(); await janela(p).getByText('Preencha: Client Secret.').waitFor();
    await p.getByRole('group', { name: 'Receber pedidos do iFood?' }).getByRole('button', { name: 'Não' }).click(); await botao(p, 'Salvar').click(); await salvo(p); await botao(p, 'Configurar iFood').click(); await p.getByPlaceholder('já preenchido').waitFor(); assert.equal(await p.getByLabel('Client ID').inputValue(), ''); await foto(p, 'ajustes-ifood'); await botao(p, 'Fechar').click();
    await botao(p, 'Configurar Uber Direct').click(); assert.equal(await p.locator('dialog [role=group]').count(), 0); await botao(p, 'Fechar').click(); await foto(p, 'ajustes-aplicativos');

    await ir(p, 'ajustes/nota'); await p.getByText('ainda não emite nota fiscal').waitFor(); await p.getByText('1 venda guardada').waitFor(); await p.getByLabel('Razão social').fill('Empresa Exemplo'); await botao(p, 'Salvar').click(); await salvo(p); await foto(p, 'ajustes-nota');

    await ir(p, 'ajustes/copia'); await foto(p, 'ajustes-copia'); await botao(p, 'Escolher a pasta').click(); await p.getByLabel('Senha da cópia').fill('senha-de-teste'); await p.getByLabel('Digite a senha de novo').fill('outra'); await botao(p, 'Escolher a pasta').last().click(); await janela(p).getByText('estão diferentes').waitFor();
    await p.getByLabel('Digite a senha de novo').fill('senha-de-teste'); await p.getByRole('group').getByRole('button', { name: 'Sim' }).click(); await foto(p, 'ajustes-copia-senha'); await janela(p).getByRole('button', { name: 'Escolher a pasta' }).click(); await janela(p).getByText('Nenhuma pasta escolhida.').waitFor(); await botao(p, 'Fechar').click();

    await ir(p, 'ajustes/celulares'); await p.getByText('Usar no celular', { exact: true }).waitFor(); await botao(p, 'Liberar no Windows').click(); await p.getByText('Só funciona no Windows.').waitFor(); await foto(p, 'ajustes-celulares');
    await ir(p, 'ajustes/sobre'); await p.getByText('Uso liberado').waitFor(); await p.getByText('A atualização só funciona no programa instalado.').waitFor(); await foto(p, 'ajustes-sobre');
    await botao(p, 'Programas de terceiros usados aqui').click(); await janela(p).getByText('MIT').first().waitFor(); await botao(p, 'Fechar').click();
    await botao(p, 'Mudar minha senha').click(); await p.getByLabel('Senha atual', { exact: true }).fill('errada'); await p.getByLabel(/^Senha nova/).fill('panela verde 1'); await p.getByLabel('Digite de novo', { exact: true }).fill('panela verde 2'); await botao(p, 'Mudar a senha').click(); await janela(p).getByText('não são iguais').waitFor();
    await p.getByLabel('Digite de novo', { exact: true }).fill('panela verde 1'); await botao(p, 'Mudar a senha').click(); await janela(p).getByText('senha atual está errada').waitFor(); await p.getByLabel('Senha atual', { exact: true }).fill(SENHAS.admin); await botao(p, 'Mudar a senha').click(); await p.getByText('Senha mudada').waitFor(); await ir(p, 'ajustes/usuarios'); await botao(p, 'Novo usuário').waitFor();
    assert.deepEqual(a.erros, []);
  } finally { await a.fechar(); }
});

test('Gestor não vê os assuntos do Admin', async () => {
  const a = await abrir({ papel: null }), p = a.pagina; p.setDefaultTimeout(8000);
  try {
    await gestor(a, p.context()); await p.reload(); await ir(p, 'ajustes/usuarios'); await p.getByText('Nome e mesas').waitFor();
    const menu = p.getByRole('navigation', { name: 'Assuntos dos ajustes' });
    assert.deepEqual(await menu.getByRole('button').evaluateAll((l) => l.map((b) => b.textContent.trim())), ['Restaurante', 'Cadastro da loja', 'Cardápio', 'Cardápio online', 'WhatsApp', 'Bairros e taxas', 'Mapa das entregas', 'Formas de pagamento', 'Caixa', 'Impressoras', 'Modelos de impressão', 'Celulares', 'Computadores', 'Sobre e minha senha']);
    await ir(p, 'ajustes/sobre'); await botao(p, 'Mudar minha senha').waitFor(); assert.equal(await p.getByText('Procurar atualização').count(), 0);
    await ir(p, 'ajustes/celulares'); await p.getByText('peça ao Admin').waitFor(); assert.deepEqual(a.erros, []);
  } finally { await a.fechar(); }
});

// Uma imagem feita no próprio navegador, com ruído para ficar pesada
const imagem = async (p, largura, altura, tipo) => Buffer.from(await p.evaluate(([l, a, t]) => { const c = document.createElement('canvas'); c.width = l; c.height = a; const x = c.getContext('2d'), d = x.createImageData(l, a); for (let i = 0; i < d.data.length; i++) d.data[i] = Math.random() * 255; x.putImageData(d, 0, 0); return c.toDataURL(t).split(',')[1]; }, [largura, altura, tipo]), 'base64');
const produto = async (a, nome) => (await a.admin('GET', '/ajustes')).produtos.find((x) => x.nome === nome);
const opcoes = async (a) => (await a.admin('GET', '/ajustes')).opcoes;
const fechou = (p) => p.waitForFunction(() => !document.querySelector('dialog'));

test('foto do produto: diminui, mostra a prévia, troca, tira e avisa quando falha', async () => {
  const a = await abrir({ largura: 1366, altura: 700 }), p = a.pagina; p.setDefaultTimeout(8000);
  try {
    await ir(p, 'ajustes/cardapio'); await botao(p, 'Mudar X-Burger').click();
    const arquivo = janela(p).locator('input[type=file]'), previa = p.getByAltText('Prévia da foto nova');
    await arquivo.setInputFiles({ name: 'foto.gif', mimeType: 'image/gif', buffer: Buffer.from('x') }); await p.getByText('Escolha uma foto JPG, PNG ou WEBP.').waitFor();
    await arquivo.setInputFiles({ name: 'ruim.png', mimeType: 'image/png', buffer: Buffer.from('x') }); await p.getByText('Não consegui abrir esta imagem').waitFor();
    // O pior caso: imagem alta e cheia de detalhes
    await arquivo.setInputFiles({ name: 'foto.webp', mimeType: 'image/webp', buffer: await imagem(p, 1500, 2200, 'image/webp') }); await previa.waitFor();
    assert.equal((await produto(a, 'X-Burger')).foto, ''); // só grava ao salvar
    const envio = p.waitForRequest((r) => r.url().endsWith('/foto') && r.method() === 'POST');
    await botao(p, 'Salvar').click(); const texto = (await envio).postDataJSON().imagem; await fechou(p);
    assert.ok(texto.startsWith('data:image/jpeg;base64,') && Buffer.from(texto.split(',')[1], 'base64').length < 250_000);
    assert.deepEqual(await p.evaluate(async (t) => { const i = new Image(); i.src = t; await i.decode(); return [i.width, i.height]; }, texto), [640, 480]);
    assert.notEqual((await produto(a, 'X-Burger')).foto, ''); await p.locator('.aj-produto', { hasText: 'X-Burger' }).locator('img[src*="/foto?v="]').waitFor(); await foto(p, 'ajustes-foto-1366');
    // Foto transparente ganha fundo branco
    await botao(p, 'Mudar X-Burger').click(); await botao(p, 'Trocar foto').waitFor();
    const vazia = Buffer.from(await p.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 50; return c.toDataURL('image/png').split(',')[1]; }), 'base64');
    await arquivo.setInputFiles({ name: 'vazia.png', mimeType: 'image/png', buffer: vazia }); await previa.waitFor();
    assert.ok(await previa.evaluate(async (i) => { await i.decode(); const c = document.createElement('canvas'), x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(5, 5, 1, 1).data[0] > 250; }));
    await botao(p, 'Remover foto').click(); await botao(p, 'Salvar').click(); await fechou(p); assert.equal((await produto(a, 'X-Burger')).foto, '');
    // Produto novo com foto que falha: o produto fica salvo, com a opção, e a pessoa é avisada
    await p.route('**/foto', (r) => r.abort());
    await botao(p, 'Novo produto').click(); await janela(p).getByLabel(/^Nome/).fill('Suco de uva'); await p.getByLabel('Preço (R$)').fill('9'); await janela(p).getByLabel('Categoria').selectOption({ label: 'Bebidas' });
    await arquivo.setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: vazia }); await previa.waitFor();
    await botao(p, 'Criar opção').click(); await p.getByLabel('Qual opção?').fill('Sem açúcar'); await botao(p, 'Salvar').click(); await janela(p).getByText('Falta tocar em Criar').waitFor(); await botao(p, 'Criar').click();
    await janela(p).getByText('Sem açúcar').waitFor(); assert.ok(!(await opcoes(a)).some((o) => o.nome === 'Sem açúcar')); // espera o produto existir
    await botao(p, 'Salvar').click(); await p.getByText('Suco de uva foi salvo.').waitFor(); await p.getByText('A foto não foi guardada.').waitFor(); await foto(p, 'ajustes-foto-falhou-1366'); await botao(p, 'Entendi').click();
    const suco = await produto(a, 'Suco de uva'); assert.equal((await opcoes(a)).find((o) => o.nome === 'Sem açúcar').produto_id, suco.id);
    // De novo, agora com a rede boa
    await p.unroute('**/foto'); await botao(p, 'Mudar Suco de uva').click(); await arquivo.setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: vazia }); await previa.waitFor(); await botao(p, 'Salvar').click(); await fechou(p); assert.notEqual((await produto(a, 'Suco de uva')).foto, '');
    // No aplicativo Android não dá para escolher arquivo
    await p.evaluate(() => { window.ImpressoraAndroid = {}; }); await botao(p, 'Mudar X-Bacon').click(); await janela(p).getByText('abra o sistema no computador').waitFor(); assert.equal(await arquivo.count(), 0);
    assert.deepEqual(a.erros, []);
  } finally { await a.fechar(); }
});

test('opções: da categoria, só de um produto e sugestões prontas', async () => {
  const a = await abrir({ largura: 1366, altura: 700 }), p = a.pagina; p.setDefaultTimeout(8000);
  try {
    await ir(p, 'ajustes/cardapio'); await botao(p, 'Mudar X-Burger').click(); const lista = p.getByRole('region', { name: 'Opções do produto' });
    await lista.getByText('Bacon extra + R$ 5,00').waitFor(); await janela(p).getByLabel(/^Nome/).fill('X-Burger da casa');
    await botao(p, 'Criar opção').click(); await botao(p, 'Criar').click(); await p.getByText('Digite o nome da opção.').waitFor();
    await p.getByLabel('Qual opção?').fill('Sem picles'); await foto(p, 'ajustes-opcao-nova-1366'); await semRolagem(p, 'opção nova'); await botao(p, 'Criar').click(); await lista.getByText('Sem picles').waitFor();
    assert.equal(await janela(p).getByLabel(/^Nome/).inputValue(), 'X-Burger da casa'); // não perde o que estava digitado
    await botao(p, 'Criar opção').click(); await p.getByLabel('Qual opção?').fill('Pão sem glúten'); await p.getByLabel('Quanto cobra a mais?').fill('4'); await botao(p, 'Todos de Lanches').click(); await botao(p, 'Criar').click(); await lista.getByText('Pão sem glúten + R$ 4,00').waitFor();
    const x = await produto(a, 'X-Burger'); let todas = await opcoes(a); assert.equal(todas.find((o) => o.nome === 'Sem picles').produto_id, x.id); assert.equal(todas.find((o) => o.nome === 'Pão sem glúten').produto_id, null);
    await botao(p, 'Apagar opção Sem milho').click(); await p.getByText('em nenhum produto de Lanches').waitFor(); await janela(p).getByRole('button', { name: 'Apagar opção', exact: true }).click(); await lista.getByText('Sem milho', { exact: true }).waitFor({ state: 'detached' });
    await botao(p, 'Fechar').click();
    // Aba Opções: a categoria vazia avisa e cria as sugestões
    const doces = todas.filter((o) => o.categoria_id === todas.find((y) => y.nome === 'Sem calda').categoria_id); for (const o of doces) await a.admin('DELETE', `/cadastro/opcoes/${o.id}`);
    await botao(p, 'Opções').click(); await p.getByText('Doces não tem opções.').waitFor(); await botao(p, 'Mudar Sem picles').waitFor(); await foto(p, 'ajustes-opcoes-1366'); await semRolagem(p, 'opções');
    await botao(p, 'Criar opções prontas em Doces').click(); await botao(p, 'Mudar Para dividir').waitFor(); await botao(p, 'Mudar Sem calda').click(); await p.getByLabel('Vale para').selectOption({ label: 'Só Pudim' }); await botao(p, 'Salvar').click(); await p.getByText('Pudim: Sem calda').waitFor();
    await botao(p, 'Mudar Sem calda').click(); await p.getByLabel('Vale para').selectOption({ label: 'Todos de Doces' }); await botao(p, 'Salvar').click(); await p.getByText('Pudim: Sem calda').waitFor({ state: 'detached' });
    // Categoria nova: oferece as sugestões na hora
    await botao(p, 'Categorias').click(); await botao(p, 'Nova categoria').click(); await janela(p).getByLabel(/^Nome/).fill('Pizzas'); await botao(p, 'Salvar').click();
    await p.getByText('Sem azeitona').waitFor(); await foto(p, 'ajustes-sugestoes-1366'); await botao(p, 'Criar opções prontas em Pizzas').click(); await fechou(p);
    const { categorias } = await a.admin('GET', '/ajustes'); todas = await opcoes(a);
    assert.deepEqual(todas.filter((o) => o.categoria_id === categorias.find((c) => c.nome === 'Pizzas').id).map((o) => [o.nome, o.preco]), [['Sem cebola', 0], ['Sem azeitona', 0]]);
    await botao(p, 'Nova categoria').click(); await janela(p).getByLabel(/^Nome/).fill('Entradas'); await botao(p, 'Salvar').click(); await botao(p, 'Agora não').click(); await botao(p, 'Mudar Entradas').waitFor(); assert.equal((await opcoes(a)).length, todas.length);
    assert.deepEqual(a.erros, []);
  } finally { await a.fechar(); }
});

test('opções: copiar de outra categoria, sem repetir', async () => {
  const a = await abrir({ largura: 1366, altura: 700 }), p = a.pagina; p.setDefaultTimeout(8000);
  try {
    const { categorias } = await a.admin('GET', '/ajustes'), lanches = categorias.find((c) => c.nome === 'Lanches'), x = await produto(a, 'X-Burger');
    const { id: mini } = await a.admin('POST', '/cadastro/categorias', { nome: 'Mini xis', setor_id: lanches.setor_id, ordem: 9 });
    await a.admin('POST', '/cadastro/opcoes', { nome: 'sem CEBOLA', preco: 0, categoria_id: mini });
    await a.admin('POST', '/cadastro/opcoes', { nome: 'Só do X-Burger', preco: 100, produto_id: x.id }); // de um produto só: não é oferecida
    const daqui = async (id) => (await opcoes(a)).filter((o) => o.categoria_id === id && !o.produto_id).map((o) => [o.nome, o.preco]), antes = await daqui(lanches.id);
    await ir(p, 'ajustes/cardapio'); await botao(p, 'Opções').click(); await semRolagem(p, 'opções com copiar'); await foto(p, 'ajustes-opcoes-copiar-aba');
    await botao(p, 'Copiar de outra categoria para Mini xis').click(); const j = janela(p);
    await j.getByLabel('Copiar de').selectOption({ label: 'Lanches' }); await j.getByText('1 opção de Lanches já existe em Mini xis').waitFor();
    assert.equal(await j.getByRole('checkbox').count(), antes.length - 1); assert.equal(await j.getByText('Só do X-Burger').count(), 0);
    await j.getByLabel('Sem milho').uncheck(); await semRolagem(p, 'copiar opções'); await foto(p, 'ajustes-opcoes-copiar');
    await botao(p, `Copiar ${antes.length - 2} opções`).click(); await fechou(p); await botao(p, 'Mudar Bacon extra').nth(1).waitFor();
    // Vai com o preço, sem a repetida e sem a desmarcada; a categoria de origem não muda
    assert.deepEqual((await daqui(mini)).sort(), [['sem CEBOLA', 0], ...antes.filter(([n]) => !['Sem cebola', 'Sem milho'].includes(n))].sort());
    assert.deepEqual(await daqui(lanches.id), antes);
    // De novo: só sobra a que ficou de fora. Depois dela, não há mais nada
    const outra = async () => { await botao(p, 'Copiar de outra categoria para Mini xis').click(); await janela(p).getByLabel('Copiar de').selectOption({ label: 'Lanches' }); };
    await outra(); await botao(p, 'Copiar 1 opção').click(); await fechou(p); await outra();
    await p.getByText('Mini xis já tem todas as opções de Lanches.').waitFor(); assert.ok(await botao(p, 'Nada para copiar').isDisabled()); await botao(p, 'Fechar').click();
    await p.setViewportSize({ width: 390, height: 740 }); await semRolagem(p, 'opções no celular'); await foto(p, 'ajustes-opcoes-copiar-celular');
    assert.deepEqual(a.erros, []);
  } finally { await a.fechar(); }
});

test('a página nunca rola: notebook, notebook ampliado, celular, tela larga e letra enorme', async () => {
  const a = await abrir({ largura: 360, altura: 600 }), p = a.pagina; p.setDefaultTimeout(8000);
  try {
    const telas = ['restaurante', 'cardapio', 'bairros', 'formas', 'caixa', 'impressoras', 'modelos', 'celulares', 'usuarios', 'aplicativos', 'nota', 'copia', 'sobre'], menu = menuAjustes(p);
    await ir(p, 'ajustes'); await menu.waitFor(); await foto(p, 'ajustes-menu-360'); await semRolagem(p, 'menu');
    await menu.getByRole('button', { name: 'Restaurante' }).click(); await p.getByText('Nome e mesas').waitFor(); assert.ok(!(await menu.isVisible())); await botao(p, 'Voltar aos assuntos').click(); await menu.waitFor();
    for (const [largura, altura, letra] of [[1366, 700, 'normal'], [911, 460, 'normal'], [390, 780, 'normal'], [360, 600, 'normal'], [1920, 1000, 'normal'], [820, 700, 'normal'], [1366, 700, 'enorme'], [360, 600, 'enorme']]) {
      await a.admin('POST', '/ajustes', { letra }); await p.reload();
      await p.setViewportSize({ width: largura, height: altura }); const nome = largura + (letra === 'enorme' ? '-enorme' : '');
      for (const t of telas) { await ir(p, 'ajustes/' + t); await p.locator('.aj-corpo h2').first().waitFor(); await p.waitForTimeout(80); await semRolagem(p, `${t} em ${nome}`); await foto(p, `ajustes-${t}-${nome}`); }
      await ir(p, 'ajustes/cardapio'); await botao(p, 'Mudar X-Burger').click(); await botao(p, 'Salvar').waitFor(); await semRolagem(p, `ficha em ${nome}`); await foto(p, `ajustes-ficha-${nome}`); await botao(p, 'Fechar').click();
    }
    assert.deepEqual(a.erros, []);
  } finally { await a.fechar(); }
});
