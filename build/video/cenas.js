// =====================================================================
// CENAS DO VÍDEO: o que a voz fala e o que acontece na tela.
//   fala      a narração, que também vira legenda
//   lido      só se a pronúncia precisar de um texto diferente
//   papel     quem está usando (admin se não disser)
//   celular   título ao lado do celular; sem isso, é a tela do computador
//   preparar  o que fazer antes de começar a gravar
//   fazer     c.clicar, c.digitar, c.mover, c.ir e c.ate(0.5) = espera chegar na metade da fala
// =====================================================================
const botao = (p, nome) => p.getByRole('button', { name: nome, exact: true }).first();
const comeca = (p, nome) => p.getByRole('button', { name: new RegExp('^' + nome) }).first();
const produto = (p, nome) => comeca(p, `Colocar ${nome},`);
const abrirTela = async (p, tela) => { await p.evaluate((t) => { location.hash = t; }, tela); await p.waitForTimeout(400); };
const menu = (p, nome) => p.locator('.lado nav button').filter({ hasText: nome }).first();
// Coloca um produto no pedido sem gravar
const por = async (p, nome) => { await produto(p, nome).click(); await comeca(p, 'Colocar no pedido').click(); await p.locator('dialog').waitFor({ state: 'detached' }); };

module.exports = [
  { fala: 'Este é o Mesa e Chapa, o sistema do seu restaurante. Caixa, mesas, delivery e motoboy, tudo num lugar só.', cartao: 'abertura' },
  { fala: 'O dia começa abrindo o caixa. Digite quanto tem na gaveta para o troco, e pronto.', movimento: false,
    preparar: (p) => abrirTela(p, 'fechar'),
    fazer: async (c, p) => { await c.ate(0.35); await c.digitar(p.getByLabel('Quanto dinheiro'), '150,00'); await c.ate(0.8); await c.clicar(botao(p, 'Abrir o caixa')); } },
  { fala: 'Para vender no balcão, toque no produto. O cliente quer sem cebola? Marque, e a cozinha recebe certinho.',
    preparar: (p) => abrirTela(p, 'caixa'),
    fazer: async (c, p) => { await c.ate(0.15); await c.clicar(produto(p, 'X-Burger')); await c.ate(0.5); await c.clicar(p.locator('dialog .escolha').filter({ hasText: 'Sem cebola' })); await c.ate(0.72); await c.clicar(comeca(p, 'Colocar no pedido')); } },
  { fala: 'Na hora de receber, escolha dinheiro e digite quanto o cliente entregou. O troco aparece na hora, e a nota também.',
    preparar: async (p) => { await abrirTela(p, 'caixa'); await por(p, 'X-Burger'); await por(p, 'Batata frita'); },
    fazer: async (c, p) => { await c.clicar(botao(p, 'Receber')); await c.ate(0.25); await c.clicar(p.locator('dialog .receber-forma').filter({ hasText: 'Dinheiro' })); await c.ate(0.45); await c.digitar(p.getByLabel('Quanto o cliente entregou'), '100,00'); await c.ate(0.66); await c.mover(p.locator('.receber-troco')); await c.ate(0.8); await c.clicar(p.locator('dialog .janela-pe .botao').first()); } },
  { fala: 'Vão dividir a conta? O programa calcula a parte de cada pessoa, e cada uma paga do seu jeito.',
    preparar: async (p) => { await abrirTela(p, 'caixa'); await por(p, 'X-Burger'); await por(p, 'X-Bacon'); await botao(p, 'Receber').click(); await p.locator('dialog').waitFor(); },
    fazer: async (c, p) => { await c.ate(0.1); await c.clicar(p.locator('dialog button').filter({ hasText: 'Dividir a conta' })); await c.ate(0.4); await c.clicar(p.getByRole('button', { name: 'Colocar mais um pessoa' })); await c.ate(0.7); await c.clicar(p.locator('dialog .receber-forma').filter({ hasText: 'Pix' })); } },
  { fala: 'O garçom faz o pedido no celular, do lado da mesa, e o papel sai na cozinha.', papel: 'garcom', celular: 'No celular do garçom',
    preparar: async () => {},
    fazer: async (c, p) => { await c.clicar(p.locator('.garcom-mesa').nth(1)); await c.ate(0.2); await c.clicar(produto(p, 'X-Salada')); await c.ate(0.4); await c.clicar(comeca(p, 'Colocar no pedido')); await c.ate(0.55); await c.clicar(comeca(p, 'Conferir pedido')); await c.ate(0.75); await c.clicar(botao(p, 'Enviar para a cozinha')); } },
  { fala: 'As cores mostram tudo: mesa livre, ocupada ou esperando a conta. Dá para trocar de mesa e juntar as contas.',
    preparar: (p) => abrirTela(p, 'mesas'),
    fazer: async (c, p) => { await c.ate(0.18); await c.mover(p.locator('.garcom-mesa').nth(0)); await c.ate(0.3); await c.mover(p.locator('.garcom-mesa').nth(3)); await c.ate(0.42); await c.mover(p.locator('.garcom-mesa').nth(6)); await c.ate(0.58); await c.clicar(p.locator('.garcom-mesa').nth(3)); await c.ate(0.72); await c.clicar(comeca(p, 'Trocar ou juntar')); await c.ate(0.86); await c.clicar(botao(p, 'Juntar mesas')); await c.clicar(comeca(p, 'Mesa 5,')); } },
  { fala: 'No delivery, digite o telefone. Se o cliente já comprou, o endereço vem junto, e a taxa do bairro entra sozinha.', papel: 'admin',
    preparar: (p) => abrirTela(p, 'delivery'),
    fazer: async (c, p) => { await c.ate(0.1); await c.digitar(p.getByLabel('Procurar cliente'), '519000'); await c.ate(0.42); await c.clicar(comeca(p, 'Cliente Exemplo')); await c.ate(0.62); await c.clicar(produto(p, 'X-Bacon')); await c.clicar(comeca(p, 'Colocar no pedido')); await c.ate(0.88); await c.mover(p.locator('.delivery-taxa')); } },
  { fala: 'No cardápio online, o cliente escolhe e pede de casa, pelo celular dele.', papel: 'admin', celular: 'No celular do cliente', dados: 'online',
    preparar: async (p, a) => { await p.goto(`http://localhost:${a.servidor.publico.porta()}`); await p.getByText('X-Burger').first().waitFor(); },
    fazer: async (c, p) => { await c.ate(0.35); await c.clicar(p.locator('.loja-produto').filter({ hasText: 'X-Burger' }).first()); await c.ate(0.6); await c.clicar(p.getByText('Sem cebola').first()); await c.ate(0.82); await c.clicar(comeca(p, 'Colocar R')); } },
  { fala: 'No restaurante, toca um som e aparece o aviso. Aceitou, a comanda sai na cozinha.', dados: 'online',
    preparar: async (p) => { await abrirTela(p, 'caixa'); await p.mouse.click(1000, 300); await botao(p, 'Aceitar pedido').waitFor(); }, // o toque libera o som do navegador
    fazer: async (c, p) => { await c.ate(0.3); await c.mover(p.getByText('Pedido novo', { exact: true }).last()); await c.ate(0.6); await c.clicar(botao(p, 'Aceitar pedido')); } },
  { fala: 'Aqui você vê onde está cada pedido. E a bebida vem em destaque, para ninguém esquecer.', dados: 'entregas',
    preparar: (p) => abrirTela(p, 'entregas'),
    fazer: async (c, p) => { await c.ate(0.12); await c.mover(p.locator('.entregas-coluna h2').nth(1)); await c.ate(0.28); await c.mover(p.locator('.entregas-coluna h2').nth(2)); await c.ate(0.58); await c.mover(p.getByText(/Suco natural/).first()); } },
  { fala: 'O motoboy recebe a rota pronta, do mais perto ao mais longe, e abre no mapa. Sem internet, continua funcionando.', papel: 'motoboy', celular: 'No celular do motoboy', dados: 'rota',
    preparar: async () => {},
    fazer: async (c, p) => { const lista = p.getByRole('checkbox'); await c.clicar(lista.nth(0)); await c.clicar(lista.nth(1)); await c.ate(0.35); await c.clicar(comeca(p, 'Sair com')); await c.clicar(botao(p, 'Peguei tudo, sair')); await c.ate(0.58); await c.mover(p.getByRole('link', { name: /Google Maps/ }).first()); await c.ate(0.8); await c.clicar(botao(p, 'Cheguei')); } },
  { fala: 'O estoque baixa a cada venda, e avisa quando está acabando.',
    preparar: (p) => abrirTela(p, 'estoque'),
    fazer: async (c, p) => { await c.ate(0.3); await c.mover(p.getByText('Refrigerante lata').first()); await c.ate(0.65); await c.mover(p.getByText('Está acabando').first()); } },
  { fala: 'Os relatórios mostram quanto entrou, o que mais saiu e como os clientes pagaram.', dados: 'vendas',
    preparar: (p) => abrirTela(p, 'relatorios'),
    fazer: async (c, p) => { await c.ate(0.25); await c.mover(p.getByText('Total vendido').first()); await c.ate(0.5); await c.mover(p.getByText('Mais vendidos').first()); await c.ate(0.75); await c.mover(p.getByText('Como pagaram').first()); } },
  { fala: 'Quer que o cliente volte? Crie um prêmio para quem pede sempre, ou um cupom de desconto.', dados: 'cupons',
    preparar: (p) => abrirTela(p, 'fidelidade'),
    fazer: async (c, p) => { await c.ate(0.25); await c.clicar(comeca(p, 'Criar a primeira campanha')); await c.ate(0.45); await c.digitar(p.getByLabel('Quantos pedidos'), '5'); await c.ate(0.58); await c.digitar(p.getByLabel('Quanto de desconto?'), '10,00'); } },
  { fala: 'Você escolhe o que sai em cada papel, e o tamanho de cada parte.',
    preparar: (p) => abrirTela(p, 'ajustes/modelos'),
    fazer: async (c, p) => { await c.ate(0.15); await c.clicar(p.getByRole('switch').first()); await c.ate(0.35); await c.clicar(botao(p, 'Cozinha')); await c.ate(0.65); await c.clicar(botao(p, 'Letra grande')); } },
  { fala: 'Tem pressa? A tecla de atalho aparece escrita em cada botão. Dá para vender sem tirar a mão do teclado.',
    preparar: (p) => abrirTela(p, 'caixa'),
    fazer: async (c, p) => { await c.ate(0.12); await c.mover(p.locator('.lado nav button').first()); await c.ate(0.4); await c.mover(p.locator('.cardapio-abas .escolha').nth(1)); await c.ate(0.65); await c.clicar(botao(p, 'Atalhos')); } },
  { fala: 'No fim do dia, conte o dinheiro da gaveta. O programa mostra se está certo.',
    preparar: (p) => abrirTela(p, 'fechar'),
    fazer: async (c, p) => { await c.ate(0.2); await c.digitar(p.getByLabel('Quanto tem na gaveta'), '200,00'); await c.ate(0.7); await c.mover(p.locator('.fc-diferenca')); } },
  { fala: 'Ficou com dúvida? O manual está no menu, com fotos e passo a passo.',
    preparar: (p) => abrirTela(p, 'caixa'),
    fazer: async (c, p) => { await c.ate(0.25); await c.clicar(menu(p, 'Manual')); await c.ate(0.6); await c.clicar(botao(p, 'Receber e dar o troco')); } },
  { fala: 'Mesa e Chapa. Simples para quem atende, completo para quem cuida.', cartao: 'fim' },
];
