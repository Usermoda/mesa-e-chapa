// Testa no navegador as telas Ajustes, Estoque e Relatórios
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { abrir } = require('./apoio');

// Fotos das telas, só quando a variável FOTOS diz em que pasta guardar
const foto = async (p, nome) => { if (process.env.FOTOS) { await p.waitForTimeout(150); await p.screenshot({ path: `${process.env.FOTOS}/${nome}.png`, fullPage: true }); } };
const semRolagem = async (p, onde) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `rolagem para o lado em ${onde}`);
const ir = async (p, t) => { await p.locator('.topo').waitFor(); await p.evaluate((x) => { location.hash = x; }, t); };
const botao = (p, name, exact = true) => p.getByRole('button', { name, exact });
const salvo = (p) => p.locator('.recado', { hasText: 'Salvo' }).waitFor();
const janela = (p) => p.locator('dialog').last();
// Um gestor já com a senha criada
async function gestor(a, contexto) {
  const { nome, pin } = await a.admin('POST', '/usuarios', { nome: 'Gestora Exemplo', papel: 'gestor' });
  const id = (await a.admin('GET', '/ajustes')).funcionarios.find((f) => f.nome === nome).id, pedir = (rota, data) => contexto.request.post(a.url + '/api' + rota, { data });
  assert.ok((await pedir('/entrar', { id, pin })).ok()); assert.ok((await pedir('/minha-senha', { pin: '4444' })).ok());
}

test('restaurante: salva só o que mudou, guarda o que falta salvar e mostra erro', async () => {
  const a = await abrir(), p = a.pagina;
  try {
    await ir(p, 'ajustes'); await p.getByText('Deixe com a cara do seu restaurante').waitFor(); await foto(p, 'ajustes-restaurante');
    assert.ok(await botao(p, 'Tudo salvo').isDisabled());
    await p.getByLabel('Nome do restaurante').fill('Cantina Exemplo'); await botao(p, 'Azul').click();
    const png = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 1600; c.height = 900; const x = c.getContext('2d'), d = x.createImageData(1600, 900); for (let i = 0; i < d.data.length; i++) d.data[i] = Math.random() * 255; x.putImageData(d, 0, 0); return c.toDataURL('image/png').split(',')[1]; });
    await p.locator('input[type=file]').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    await p.getByAltText('Logo do restaurante').waitFor({ timeout: 15000 });
    // Trocar de assunto e uma mudança de outra pessoa não apagam o que foi digitado
    await botao(p, 'Caixa').first().click(); await ir(p, 'ajustes/caixa'); await p.getByText('Como o caixa funciona').waitFor();
    await a.admin('POST', '/ajustes', { rodape_cupom: 'Volte sempre' }); await p.waitForTimeout(300);
    await ir(p, 'ajustes/restaurante'); assert.equal(await p.getByLabel('Nome do restaurante').inputValue(), 'Cantina Exemplo');
    const pedido = p.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/api/ajustes'));
    await botao(p, 'Salvar').click(); assert.deepEqual(Object.keys((await pedido).postDataJSON()).sort(), ['cor', 'logo', 'nome_restaurante']);
    await salvo(p); await p.locator('.topo', { hasText: 'Cantina Exemplo' }).waitFor();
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
  const a = await abrir(), p = a.pagina;
  try {
    await ir(p, 'ajustes/cardapio'); await botao(p, 'Cadastrar um produto').click();
    await janela(p).getByLabel(/^Nome/).fill('X-Teste'); await botao(p, 'Salvar').click(); await janela(p).getByText('Preço: digite um valor').waitFor();
    await p.getByLabel('Preço (R$)').fill('25,90'); await p.getByRole('group', { name: 'Controlar o estoque?' }).getByRole('button', { name: 'Sim' }).click(); await p.getByLabel('Avisar quando chegar em').fill('3');
    await p.getByText('Dados para nota fiscal e aplicativos').click(); await p.getByLabel('NCM').fill('12'); await botao(p, 'Salvar').click(); await janela(p).getByText('NCM inválido.').waitFor(); await foto(p, 'ajustes-produto');
    await p.getByLabel('NCM').fill('21069090'); await botao(p, 'Salvar').click(); await salvo(p);
    let x = (await a.admin('GET', '/ajustes')).produtos.find((y) => y.nome === 'X-Teste'); assert.equal(x.preco, 2590); assert.equal(x.estoque_minimo, 3); assert.equal(x.ncm, '21069090'); assert.equal(x.origem, '0');
    await p.getByRole('button', { name: /^X-Teste: tem hoje/ }).click(); await p.getByRole('button', { name: /^X-Teste: em falta/ }).waitFor(); await foto(p, 'ajustes-cardapio');
    await botao(p, 'Mudar X-Teste').click(); await botao(p, 'Apagar').click(); await janela(p).getByRole('button', { name: 'Apagar', exact: true }).click(); await p.locator('.recado', { hasText: 'Apagado' }).waitFor();
    x = (await a.admin('GET', '/ajustes')).produtos.find((y) => y.nome === 'X-Teste'); assert.equal(x, undefined);

    await botao(p, 'Categorias').click(); await botao(p, 'Descer Lanches').click(); await p.waitForFunction(() => document.querySelector('.aj-linha .forte').textContent === 'Pratos'); await foto(p, 'ajustes-categorias');
    assert.deepEqual((await a.admin('GET', '/cardapio')).categorias.map((c) => c.nome), ['Pratos', 'Lanches', 'Bebidas', 'Doces']);
    // Erro do servidor aparece dentro da janela
    await botao(p, 'Mudar Doces').click(); await botao(p, 'Apagar').click(); await janela(p).getByRole('button', { name: 'Apagar', exact: true }).click(); await p.locator('dialog .aviso.erro', { hasText: 'ainda tem produtos' }).waitFor(); await foto(p, 'ajustes-erro-janela'); await botao(p, 'Fechar').click();
    await botao(p, 'Opções').click(); await botao(p, 'Criar opção em Doces').click(); await janela(p).getByLabel(/^Nome/).fill('Calda extra'); await p.getByLabel('Quanto cobra a mais?').fill('3'); await botao(p, 'Salvar').click(); await p.getByText('Calda extra + R$ 3,00').waitFor(); await foto(p, 'ajustes-opcoes');

    await ir(p, 'ajustes/bairros'); await botao(p, 'Cadastrar um bairro').click(); await p.getByLabel('Nome do bairro').fill('Jardim Exemplo'); await p.getByLabel('Taxa de entrega').fill('7,5'); await botao(p, 'Salvar').click(); await p.getByText('R$ 7,50').waitFor(); await foto(p, 'ajustes-bairros');
    await ir(p, 'ajustes/formas'); await botao(p, 'Criar forma de pagamento').click(); await janela(p).getByLabel(/^Nome/).fill('Vale'); await p.getByLabel('Que tipo é?').selectOption('outro'); await botao(p, 'Salvar').click(); await botao(p, 'Mudar Vale').waitFor(); await foto(p, 'ajustes-formas');

    await ir(p, 'ajustes/impressoras'); await botao(p, 'Imprimir um teste: Caixa').click(); await p.getByText('Teste enviado.').waitFor();
    await botao(p, 'Acrescentar um lugar, como Bar').click(); await p.getByLabel('Nome do lugar').fill('Bar'); await janela(p).getByLabel(/^Impressora/).selectOption('rede:'); await p.getByLabel('Endereço da impressora').fill('192.168'); await botao(p, 'Salvar').click();
    await janela(p).getByText('Endereço da impressora inválido').waitFor(); await foto(p, 'ajustes-bar'); await p.getByLabel('Endereço da impressora').fill('127.0.0.1'); await botao(p, 'Salvar').click(); await p.getByText('Pela rede: 127.0.0.1').waitFor();
    await botao(p, 'Imprimir um teste: Bar').click(); await p.getByText('O teste não saiu.').waitFor(); await foto(p, 'ajustes-impressoras');
    await botao(p, 'Mudar impressora: Caixa').click(); await p.getByLabel('Largura do papel').selectOption('58'); await botao(p, 'Salvar').click(); await p.getByText('Papel de 58 mm').waitFor();
    assert.equal((await a.admin('GET', '/ajustes')).config.largura_papel, '58');
    assert.deepEqual(a.erros, []);
  } finally { await a.fechar(); }
});

test('só do Admin: usuários, aplicativos, nota, cópia e sobre', async () => {
  let pasta = ''; const a = await abrir({ sistema: { escolherPasta: async () => pasta } }), p = a.pagina;
  try {
    await ir(p, 'ajustes/usuarios'); await botao(p, 'Cadastrar um usuário').click(); await botao(p, 'Salvar').click(); await janela(p).getByText('Preencha: Nome.').waitFor();
    await janela(p).getByLabel(/^Nome/).fill('Pessoa Exemplo'); await p.getByLabel('Tipo').selectOption('gestor'); await botao(p, 'Salvar').click(); await p.getByText('Esta senha aparece só agora').waitFor();
    const pin = await p.locator('dialog .total').textContent(); assert.match(pin, /^\d{4}$/); await foto(p, 'ajustes-senha-provisoria'); await botao(p, 'Já anotei').click(); assert.equal(await p.getByText(pin, { exact: true }).count(), 0);
    await botao(p, 'Mudar Garçom').click(); await botao(p, 'Esqueceu a senha: criar outra').click(); await janela(p).getByRole('button', { name: 'Criar outra senha' }).click(); await p.getByText('Senha de Garçom').waitFor(); await botao(p, 'Já anotei').click();
    await botao(p, 'Mudar Pessoa Exemplo').click(); await botao(p, 'Apagar').click(); await janela(p).getByRole('button', { name: 'Apagar', exact: true }).click(); await p.locator('.recado', { hasText: 'Apagado' }).waitFor(); assert.equal(await p.getByText('Pessoa Exemplo').count(), 0); await foto(p, 'ajustes-usuarios');
    await botao(p, 'Mudar Admin').click(); await janela(p).getByLabel(/^Nome/).fill('Dona Exemplo'); await botao(p, 'Salvar').click(); await p.getByText('Dona Exemplo: sair').waitFor();

    await ir(p, 'ajustes/aplicativos'); await botao(p, 'Configurar iFood').click(); await p.getByLabel('Client ID').fill('valor-inventado'); await p.getByRole('group').getByRole('button', { name: 'Sim' }).click(); await botao(p, 'Salvar').click(); await janela(p).getByText('Preencha: Client Secret.').waitFor();
    await p.getByRole('group').getByRole('button', { name: 'Não' }).click(); await botao(p, 'Salvar').click(); await salvo(p); await botao(p, 'Configurar iFood').click(); await p.getByPlaceholder('já preenchido').waitFor(); assert.equal(await p.getByLabel('Client ID').inputValue(), ''); await foto(p, 'ajustes-ifood'); await botao(p, 'Fechar').click();
    await botao(p, 'Configurar Uber Direct').click(); assert.equal(await p.locator('dialog [role=group]').count(), 0); await botao(p, 'Fechar').click(); await foto(p, 'ajustes-aplicativos');

    await ir(p, 'ajustes/nota'); await p.getByText('ainda não emite nota fiscal').waitFor(); await p.getByText('1 venda guardada').waitFor(); await p.getByLabel('Razão social').fill('Empresa Exemplo'); await botao(p, 'Salvar').click(); await salvo(p); await foto(p, 'ajustes-nota');

    await ir(p, 'ajustes/copia'); await foto(p, 'ajustes-copia'); await botao(p, 'Escolher a pasta').click(); await p.getByLabel('Senha da cópia').fill('senha-de-teste'); await p.getByLabel('Digite a senha de novo').fill('outra'); await botao(p, 'Escolher a pasta').last().click(); await janela(p).getByText('estão diferentes').waitFor();
    await p.getByLabel('Digite a senha de novo').fill('senha-de-teste'); await p.getByRole('group').getByRole('button', { name: 'Sim' }).click(); await foto(p, 'ajustes-copia-senha'); await janela(p).getByRole('button', { name: 'Escolher a pasta' }).click(); await janela(p).getByText('Nenhuma pasta escolhida.').waitFor(); await botao(p, 'Fechar').click();

    await ir(p, 'ajustes/celulares'); await p.getByText('Usar no celular').waitFor(); await botao(p, 'Liberar no Windows').click(); await p.getByText('Só funciona no Windows.').waitFor(); await foto(p, 'ajustes-celulares');
    await ir(p, 'ajustes/sobre'); await p.getByText('Uso liberado').waitFor(); await p.getByText('A atualização só funciona no programa instalado.').waitFor(); await foto(p, 'ajustes-sobre');
    await botao(p, 'Programas de terceiros usados aqui').click(); await janela(p).getByText('MIT').first().waitFor(); await botao(p, 'Fechar').click();
    await botao(p, 'Mudar minha senha').click(); await p.getByLabel('Senha nova').fill('5678'); await p.getByLabel('Digite de novo').fill('5679'); await botao(p, 'Mudar a senha').click(); await janela(p).getByText('estão diferentes').waitFor();
    await p.getByLabel('Digite de novo').fill('5678'); await botao(p, 'Mudar a senha').click(); await p.getByText('Senha mudada').waitFor(); await ir(p, 'ajustes/usuarios'); await p.getByText('Quem usa o sistema?').waitFor();
    assert.deepEqual(a.erros, []);
  } finally { await a.fechar(); }
});

test('Gestor não vê os assuntos do Admin', async () => {
  const a = await abrir({ papel: null }), p = a.pagina;
  try {
    await gestor(a, p.context()); await p.reload(); await ir(p, 'ajustes/usuarios'); await p.getByText('Deixe com a cara do seu restaurante').waitFor();
    const menu = p.getByRole('navigation', { name: 'Assuntos dos ajustes' });
    assert.deepEqual(await menu.getByRole('button').allTextContents(), ['Restaurante', 'Cardápio', 'Bairros e taxas', 'Mapa das entregas', 'Formas de pagamento', 'Caixa', 'Impressoras', 'Celulares', 'Sobre e minha senha']);
    await ir(p, 'ajustes/sobre'); await botao(p, 'Mudar minha senha').waitFor(); assert.equal(await p.getByText('Procurar atualização').count(), 0);
    await ir(p, 'ajustes/celulares'); await p.getByText('peça ao Admin').waitFor(); assert.deepEqual(a.erros, []);
  } finally { await a.fechar(); }
});

test('estoque: chegou, perdeu, contou, ligou e desligou', async () => {
  const a = await abrir(), p = a.pagina;
  try {
    await ir(p, 'estoque'); await p.getByText('Está acabando (1)').waitFor(); // 13 comprados, 2 vendidos, avisa em 12
    assert.equal(await p.locator('.est-item.baixo .est-numero').textContent(), '11');
    await botao(p, 'Chegou mercadoria: Refrigerante lata').click(); await p.getByLabel('Quantos chegaram?').fill('1,5'); await botao(p, 'Salvar').click(); await janela(p).getByText('números inteiros').waitFor();
    await p.getByLabel('Quantos chegaram?').fill('24'); await botao(p, 'Salvar').click(); await p.getByText('Tem o suficiente').waitFor(); assert.equal(await p.locator('.est-numero').textContent(), '35');
    await botao(p, 'Perdi ou estragou: Refrigerante lata').click(); await p.getByLabel('Quantos perdeu?').fill('2'); await botao(p, 'Salvar').click(); await janela(p).getByText('Diga o motivo').waitFor(); await foto(p, 'estoque-perda'); await p.getByLabel('O que aconteceu?').fill('Caiu no chão'); await botao(p, 'Salvar').click(); await p.locator('.est-numero', { hasText: '33' }).waitFor();
    await botao(p, 'Contei tudo: Refrigerante lata').click(); await p.getByLabel('Quantos você contou?').fill('10'); await botao(p, 'Salvar').click(); await p.getByText('Está acabando (1)').waitFor();
    await p.getByText('Começar a controlar outro produto').click(); await botao(p, 'Controlar Pudim').click(); await p.getByLabel('Quantos você tem agora?').fill('8'); await p.getByLabel('Avisar quando chegar em').fill('2'); await botao(p, 'Salvar').click(); await botao(p, 'Contei tudo: Pudim').waitFor();
    await p.getByText('O que aconteceu com o estoque').click(); await p.getByText('Perderam-se 2 de Refrigerante lata').waitFor(); await p.getByText('Contagem de Refrigerante lata: antes 33, agora 10').waitFor(); await foto(p, 'estoque'); await semRolagem(p, 'estoque');
    await botao(p, 'Avisa em 2: mudar: Pudim').click(); await botao(p, 'Parar de controlar este produto').click(); await botao(p, 'Contei tudo: Pudim').waitFor({ state: 'detached' });
    assert.deepEqual(a.erros, []);
  } finally { await a.fechar(); }
});

test('relatórios: números, planilha protegida, fechamento e cancelamento', async () => {
  const a = await abrir(), p = a.pagina;
  try {
    const card = await a.admin('GET', '/cardapio'), pudim = card.produtos.find((x) => x.nome === 'Pudim'), perigoso = await a.admin('POST', '/cadastro/produtos', { nome: '=1+1;"x"', categoria_id: pudim.categoria_id, preco: 500 });
    const v = await a.admin('POST', '/vendas', { chave: 'relatorio-01', tipo: 'balcao', itens: [{ produto_id: perigoso.id, qtd: 1 }] }); await a.admin('POST', `/vendas/${v.id}/pagar`, { chave: 'relatorio-02', forma_id: card.formas[0].id, recebido: 500 });
    await ir(p, 'relatorios'); await p.locator('.total', { hasText: 'R$ 33,00' }).waitFor(); // 2 pudins + 5,00
    await botao(p, `Ver venda ${v.id}`).click(); await botao(p, 'Cancelar esta venda').click(); assert.ok(await botao(p, 'Cancelar a venda').isDisabled()); await foto(p, 'relatorios-cancelar');
    await botao(p, 'Fechar').last().click(); await botao(p, 'Fechar').click();
    const espera = p.waitForEvent('download'); await botao(p, 'Baixar planilha').click(); const csv = fs.readFileSync(await (await espera).path(), 'utf8');
    assert.ok(csv.startsWith('\ufeffPeríodo;')); assert.ok(csv.includes(`"'=1+1;""x""";1;5,00`)); assert.ok(csv.includes('Total vendido;33,00'));
    // Cancela uma venda com o caixa ainda aberto
    await botao(p, `Ver venda ${v.id}`).click(); await botao(p, 'Cancelar esta venda').click(); await p.getByLabel('Qual o motivo?').fill('Pedido errado'); await botao(p, 'Cancelar a venda').click(); await p.getByText('Cancelada. Pedido errado').waitFor(); await botao(p, 'Fechar').click(); await p.locator('.total', { hasText: 'R$ 28,00' }).first().waitFor();
    // Depois de fechar o caixa, não dá mais: o erro aparece na janela
    await a.admin('POST', '/caixa/fechar', { contado: 19000 }); await p.getByText('Faltou R$ 10,00').waitFor(); await foto(p, 'relatorios');
    const outra = (await a.admin('GET', '/relatorio?de=2000-01-01&ate=2999-01-01')).ultimas.find((x) => x.status === 'paga').id;
    await botao(p, `Ver venda ${outra}`).click(); await botao(p, 'Cancelar esta venda').click(); await p.getByLabel('Qual o motivo?').fill('Teste'); await botao(p, 'Cancelar a venda').click(); await janela(p).getByText('já foi fechado').waitFor(); await foto(p, 'relatorios-erro'); await botao(p, 'Fechar').click();
    await botao(p, 'Ontem').click(); await p.getByText('Nenhuma venda paga neste período.').waitFor(); await botao(p, 'Escolher datas').click(); await p.getByLabel('Do dia').fill('2026-02-02'); await p.getByLabel('Até o dia').fill('2026-02-01'); await p.getByText('O primeiro dia precisa ser antes').waitFor();
    assert.deepEqual(a.erros, []);
  } finally { await a.fechar(); }
});

test('cabe no celular de 360px com letra enorme e na tela de 1920px', async () => {
  const a = await abrir({ largura: 360, altura: 740 }), p = a.pagina;
  try {
    await a.admin('POST', '/ajustes', { letra: 'enorme' }); await p.reload(); await ir(p, 'ajustes'); const menu = p.getByRole('navigation', { name: 'Assuntos dos ajustes' }); await menu.waitFor(); await foto(p, 'ajustes-celular'); await semRolagem(p, 'menu');
    await menu.getByRole('button', { name: 'Restaurante' }).click(); await p.getByText('Deixe com a cara').waitFor(); assert.ok(!(await menu.isVisible())); await botao(p, 'Voltar aos assuntos').click(); await menu.waitFor();
    const telas = ['restaurante', 'cardapio', 'bairros', 'formas', 'caixa', 'impressoras', 'celulares', 'usuarios', 'aplicativos', 'nota', 'copia', 'sobre'].map((x) => 'ajustes/' + x).concat('estoque', 'relatorios');
    for (const [largura, sufixo] of [[360, 'celular'], [820, ''], [1024, ''], [1920, '']]) {
      await p.setViewportSize({ width: largura, height: 800 });
      for (const t of telas) { await ir(p, t); await p.locator('main h1, main h2').filter({ visible: true }).first().waitFor(); await p.waitForTimeout(80); await semRolagem(p, `${t} em ${largura}px`); if (sufixo) await foto(p, `${t.replace('/', '-')}-${sufixo}`); }
    }
    assert.deepEqual(a.erros, []);
  } finally { await a.fechar(); }
});
