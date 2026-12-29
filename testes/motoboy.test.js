// Motoboy: mapa, rota, entrega na rua sem Wi-Fi e acerto no caixa
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { abrir, SENHAS } = require('./apoio');
const { ibgeFalso, CIDADE, VIZINHA } = require('./ibge-falso');
const { criarMapa, ordenarRota, nomeDeRua } = require('../servidor/mapa');
const { criarServidor } = require('../servidor/servidor');
const QRCode = require('qrcode');

const foto = (a, nome) => process.env.CAPTURAS && a.pagina.waitForTimeout(300).then(() => a.pagina.screenshot({ path: `${process.env.CAPTURAS}/${nome}.png` }));
let k = 0; const chave = () => `moto-${String(++k).padStart(6, '0')}`;
async function iniciar(t, opcoes = {}) {
  const a = await abrir({ papel: 'motoboy', largura: 360, altura: 640, movimento: false, ...opcoes }); t.after(a.fechar); a.pagina.setDefaultTimeout(15000);
  a.botao = (nome, exato = true) => a.pagina.getByRole('button', { name: nome, exact: exato });
  a.ver = (x) => a.pagina.getByText(x).first().waitFor();
  a.bairros = await a.admin('GET', '/bairros');
  // Um pedido de entrega para um endereço da cidade inventada
  a.pedido = async (rua, numero, { forma = 1, troco = 0, bairro = 'Centro' } = {}) => {
    const b = a.bairros.find((x) => x.nome === bairro) || a.bairros[a.bairros.push({ nome: bairro, ...(await a.admin('POST', '/cadastro/bairros', { nome: bairro, taxa: 500 })) }) - 1];
    const c = await a.admin('POST', '/clientes', { nome: `Cliente ${++k}`, telefone: `519${String(k).padStart(8, '0')}`, endereco: { rua, numero, bairro_id: b.id, complemento: 'Apto 2', referencia: 'Portão azul' } });
    return a.admin('POST', '/vendas', { chave: chave(), tipo: 'entrega', cliente_id: c.id, endereco_id: c.enderecos[0].id, forma_id: forma, troco_para: troco, itens: [{ produto_id: 1, qtd: 1 }] });
  };
  // A página inteira cabe na tela: só a lista rola por dentro
  a.semRolar = async () => assert.ok(await a.pagina.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth), 'a página rolou');
  return a;
}
const no = (a, id) => a.admin('GET', '/entregas').then((l) => l.find((v) => v.id === id));

test('mapa: nomes de rua escritos de jeitos diferentes viram o mesmo', () => {
  for (const [a, b] of [['R. Dr. Flores da Cunha', 'RUA DOUTOR FLORES DA CUNHA'], ['Av 7 de setembro', 'AVENIDA SETE DE SETEMBRO'], ['rua vinte e quatro de outubro', 'RUA 24 DE OUTUBRO'], ['Rua 1º de Maio', 'RUA PRIMEIRO DE MAIO']]) assert.equal(nomeDeRua(a).completa, nomeDeRua(b).completa);
  assert.equal(nomeDeRua('Flores da Cunha').curta, nomeDeRua('Rua Doutor Flores da Cunha').curta);
  assert.notEqual(nomeDeRua('Rua E').completa, nomeDeRua('Rua A').completa);
});

test('mapa: baixa a cidade, acha endereços e aceita o que não acha', async () => {
  const chamadas = [], pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'mapa-teste-')); let fora = false;
  const m = criarMapa(path.join(pasta, 'mapa.db'), { buscar: ibgeFalso({ chamadas, falhar: () => fora }) });
  assert.equal(m.localizar({ rua: 'Rua do Centro', numero: '10', bairro: 'Centro' }), null); // antes de baixar
  assert.deepEqual((await m.cidades('RS')).map((c) => c.nome), ['Cidade de Teste', "Santa Barbara D'oeste", 'Santo Ângelo', 'Vizinha']);
  assert.throws(() => m.baixar('RS', '../../x'), /cidade/); assert.throws(() => m.baixar('XX', CIDADE), /estado/);
  const { pronto } = m.baixar('RS', CIDADE); assert.throws(() => m.baixar('RS', CIDADE), /já está/); await pronto;
  assert.equal(m.situacao().erro, ''); assert.equal(m.situacao().mapa.enderecos, '101');
  const achar = (rua, numero, bairro) => m.localizar({ rua, numero, bairro });
  assert.equal(achar('R. Dr. Flores da Cunha', '100 fundos', 'Centro').precisao, 'numero');
  assert.ok(Math.abs(achar('Flores da Cunha', '100', 'Centro').lng + 50.999) < 1e-6);
  assert.equal(achar('Rua Flores da Cuhna', '100', 'Centro').precisao, 'numero');  // letra trocada
  assert.equal(achar('Rua do Centro', '104', 'Centro').precisao, 'rua');           // número vizinho
  assert.equal(achar('Rua do Centro', 's/n', 'Centro').precisao, 'rua');
  assert.ok(achar('Rua A', '50', 'Longe').lat < -30.08); assert.ok(achar('Rua A', '50', 'Centro').lat > -30.01); // mesma rua em dois bairros
  assert.equal(achar('Rua A', '50', ''), null);                                    // sem o bairro não chuta
  assert.equal(achar('Rua Inexistente', '1', 'Jardim Teste').precisao, 'bairro');
  assert.equal(achar('Rua Inexistente', '1', 'Outro Lugar'), null); assert.equal(achar('Rua do Setor', '1', ''), null);
  // Sem internet, o mapa que já existia continua valendo
  fora = true; await m.baixar('RS', CIDADE).pronto; assert.match(m.situacao().erro, /internet/); assert.equal(achar('Rua do Centro', '10', 'Centro').precisao, 'numero');
  m.fechar(); const de_novo = criarMapa(path.join(pasta, 'mapa.db')); assert.equal(de_novo.situacao().mapa.cidade, 'Cidade de Teste'); de_novo.fechar();
  assert.deepEqual(fs.readdirSync(pasta), ['mapa.db']); assert.ok(chamadas.every((u) => u.startsWith('https://ftp.ibge.gov.br/')));
  fs.rmSync(pasta, { recursive: true });
});

test('rota: sempre o mais perto de onde ele está; sem posição fica no fim', () => {
  const p = (id, lat) => ({ id, posicao: lat === null ? null : { lat, lng: 0 } });
  assert.deepEqual(ordenarRota({ lat: 0, lng: 0 }, [p(1, 5), p(2, null), p(3, 1), p(4, -2), p(5, 2)]).map((x) => x.id), [3, 5, 1, 4, 2]);
  assert.deepEqual(ordenarRota(null, [p(1, 5), p(2, null)]).map((x) => x.id), [1, 2]);
});

test('banco da versão 0.1.0 ganha o motoboy sem perder nada', () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'migra-')), arq = path.join(pasta, 'restaurante.db');
  const antigo = require('../servidor/banco').MIGRACOES[0], d = new DatabaseSync(arq);
  d.exec(antigo); d.exec("PRAGMA user_version = 1; INSERT INTO funcionarios (id, nome, papel, pin_hash, trocar_pin) VALUES (1,'Admin','admin','x',0),(2,'Vendedor','atendente','y',1); INSERT INTO caixas (aberto_em, aberto_por, valor_inicial) VALUES ('2026-12-28 10:00:00', 2, 100)"); d.close();
  const s = criarServidor({ arquivoBanco: arq, porta: 0 });
  assert.deepEqual(s.banco.todos('SELECT id, nome, usuario, papel, trocar_pin FROM funcionarios').map((x) => ({ ...x })), [{ id: 1, nome: 'Admin', usuario: 'admin', papel: 'admin', trocar_pin: 1 }, { id: 2, nome: 'Vendedor', usuario: 'vendedor', papel: 'atendente', trocar_pin: 1 }]);
  s.banco.executar("INSERT INTO funcionarios (nome, papel, pin_hash) VALUES ('M','motoboy','z')");
  assert.equal(s.banco.um('PRAGMA foreign_keys').foreign_keys, 1); assert.throws(() => s.banco.executar('DELETE FROM funcionarios WHERE id = 2'), /FOREIGN KEY/);
  s.mapa.fechar(); s.banco.fechar(); s.integracoes.parar(); fs.rmSync(pasta, { recursive: true });
});

test('motoboy: escolhe, segue a rota, entrega sem Wi-Fi e acerta no caixa', async (t) => {
  const a = await iniciar(t);
  const longe = await a.pedido('Avenida Sete de Setembro', '100', { bairro: 'Jardim Teste' });
  const perto = await a.pedido('Rua do Centro', '100', { troco: 10000 });
  const meio = await a.pedido('R. Dr. Flores da Cunha', '50');
  await a.admin('POST', '/caixa/abrir', { valor: 0 }); await a.admin('POST', `/vendas/${meio.id}/pagar`, { chave: chave(), forma_id: 2, recebido: meio.falta });
  await a.pagina.getByRole('checkbox').nth(2).waitFor();
  assert.deepEqual(await a.pagina.getByRole('checkbox').evaluateAll((l) => l.map((x) => x.getAttribute('aria-label'))), [perto, meio, longe].map((v) => 'Pedido ' + v.id));
  assert.ok(await a.botao('Marque os pedidos').isDisabled()); await foto(a, 'motoboy-lista'); await a.semRolar();
  for (const v of [longe, perto, meio]) await a.pagina.getByRole('checkbox', { name: 'Pedido ' + v.id }).click();
  await foto(a, 'motoboy-marcados'); await a.botao('Sair com 3 pedidos').click();
  await a.ver('Sua rota: faltam 3 entregas'); await a.ver('não feche nem atualize'); await a.semRolar();
  const agora = a.pagina.getByRole('region', { name: 'Entrega de agora' });
  await agora.getByText('Rua do Centro, 100').waitFor(); await agora.getByText(/Levar R\$ .* de troco/).waitFor(); await foto(a, 'motoboy-rota');
  // Os links levam só o endereço: nem nome, nem telefone, nem complemento
  const google = new URL(await agora.getByRole('link', { name: 'Abrir no Google Maps' }).getAttribute('href'));
  assert.equal(google.searchParams.get('destination'), 'Rua do Centro, 100, Centro, Cidade de Teste - RS');
  const rota = new URL(await a.pagina.getByRole('link', { name: 'Ver a rota inteira' }).getAttribute('href'));
  assert.equal(rota.searchParams.get('waypoints').split('|').length, 2); assert.match(rota.searchParams.get('destination'), /Sete de Setembro/);
  for (const l of await a.pagina.getByRole('link').evaluateAll((x) => x.map((e) => decodeURIComponent(e.href)))) if (!l.startsWith('tel:')) assert.doesNotMatch(l, /Cliente|519|Apto|azul/);
  assert.equal((await no(a, perto.id)).entrega_status, 'rua'); assert.equal((await no(a, perto.id)).motoboy.nome, 'Motoboy');

  // Na rua: o caixa some
  await a.pagina.route('**/api/**', (r) => r.abort());
  await a.botao('Cheguei').click(); await agora.getByText('Chegou às').waitFor(); await a.ver('Horários guardados no celular'); await foto(a, 'motoboy-chegou');
  await a.botao('Entreguei').click(); await a.pagina.getByRole('dialog').getByText(/Cobrar R\$.*Dinheiro.*Troco: R\$/).waitFor(); await foto(a, 'motoboy-receber'); await a.botao('Sim, entreguei').click(); // o pedido já dizia Dinheiro
  await a.ver('1 entrega guardada no celular'); await agora.getByText('Flores da Cunha').waitFor();
  await a.botao('Cheguei').click(); await a.botao('Entreguei').click(); await a.botao('Sim, entreguei').click();
  await a.botao('Não deu').click(); await a.botao('Ninguém atendeu').click(); await a.ver('3 entregas guardadas'); await a.semRolar(); await foto(a, 'motoboy-sem-rede');
  assert.equal((await no(a, meio.id)).entrega_status, 'rua');
  // Terminadas as entregas, só sobra no celular o que falta mandar, sem dados do cliente
  assert.doesNotMatch(await a.pagina.evaluate((id) => localStorage.getItem('motoboy-rota-' + id), 4), /Flores|Cliente \d|519\d{8}/);

  // Voltou ao Wi-Fi: tudo vai sozinho
  await a.pagina.unroute('**/api/**'); await a.pagina.evaluate(() => window.dispatchEvent(new Event('online')));
  await a.ver('Acerte no caixa'); await foto(a, 'motoboy-acerto');
  assert.equal((await no(a, meio.id)).status, 'paga');
  let v = await no(a, perto.id); assert.equal(v.entrega_status, 'rua'); assert.equal(v.motoboy.resultado, 'entregue'); assert.equal(v.motoboy.forma, 'Dinheiro'); assert.ok(v.motoboy.saiu_em <= v.motoboy.chegou_em && v.motoboy.chegou_em <= v.motoboy.resultado_em);
  v = await no(a, longe.id); assert.equal(v.motoboy.resultado, 'voltou'); await a.ver('Voltou: Ninguém atendeu');
  // O caixa recebe o dinheiro dele e fecha o pedido
  await a.admin('POST', `/vendas/${perto.id}/pagar`, { chave: chave(), forma_id: 1, recebido: perto.falta }); // o motoboy já entregou: fecha sozinho
  assert.deepEqual([(await no(a, perto.id)).status, (await no(a, perto.id)).entrega_status], ['paga', 'entregue']);
  await a.pagina.getByText('Acerte no caixa').waitFor({ state: 'detached' });
  // O que voltou pode sair de novo
  await a.pagina.getByRole('checkbox', { name: 'Pedido ' + longe.id }).click(); await a.botao('Sair com 1 pedido').click(); await a.ver('Sua rota: falta 1 entrega');
  assert.equal((await no(a, longe.id)).motoboy.resultado, ''); assert.equal((await no(a, longe.id)).motoboy.chegou_em, null);
  assert.deepEqual(a.erros, []);
});

test('tela: pedido feito enquanto ela ainda se ligava ao servidor também aparece', async (t) => {
  const a = await iniciar(t); let soltar; const espera = new Promise((ok) => { soltar = ok; });
  // Segura a linha de avisos: a lista já foi lida, mas a tela ainda não está escutando
  await a.pagina.route('**/api/eventos', async (r) => { await espera; await r.continue(); });
  await a.pagina.reload(); await a.ver('Pedidos para entregar'); await a.pagina.waitForTimeout(500);
  const v = await a.pedido('Rua do Centro', '100'); await a.pagina.waitForTimeout(300);
  assert.equal(await a.pagina.getByRole('checkbox').count(), 0); soltar();
  await a.pagina.getByRole('checkbox', { name: 'Pedido ' + v.id }).waitFor({ timeout: 5000 });
});

test('motoboy: abre a rota guardada sem o caixa, e muda a ordem', async (t) => {
  const a = await iniciar(t);
  const um = await a.pedido('Rua do Centro', '100'), dois = await a.pedido('Rua Que Não Existe', '1', { bairro: 'Outro Lugar' });
  for (const v of [um, dois]) await a.pagina.getByRole('checkbox', { name: 'Pedido ' + v.id }).click();
  await a.botao('Sair com 2 pedidos').click(); await a.ver('Sua rota: faltam 2 entregas');
  // Os arquivos da tela vêm da cópia do aplicativo; os dados não respondem
  await a.pagina.route('**/api/**', (r) => r.abort()); a.pagina.on('dialog', (d) => d.accept()); await a.pagina.reload();
  await a.ver('Fora do Wi-Fi do restaurante'); await a.ver('Sua rota: faltam 2 entregas');
  await a.botao(`Ir agora ao pedido ${dois.id}`).click(); await a.ver('Não achei este endereço no mapa guardado'); await foto(a, 'motoboy-guardada');
  await a.botao('Não deu').click(); await a.botao('Endereço errado').click(); await a.ver('Sua rota: falta 1 entrega');
  await a.pagina.unroute('**/api/**'); // a própria tela percebe e volta ao normal
  await a.ver('não feche nem atualize'); assert.equal((await no(a, dois.id)).motoboy.motivo, 'Endereço errado');
  assert.deepEqual(a.erros, []);
});

test('celular: pedidos com mais de 24 horas são apagados ao abrir, mesmo sem conexão', async (t) => {
  const a = await iniciar(t); const v = await a.pedido('Rua do Centro', '100');
  await a.pagina.getByRole('checkbox').click(); await a.botao('Sair com 1 pedido').click(); await a.ver('Sua rota: falta 1 entrega'); await a.pagina.waitForTimeout(300);
  await a.pagina.route('**/api/**', (r) => r.abort()); a.pagina.on('dialog', (d) => d.accept());
  await a.pagina.evaluate((id) => { const g = JSON.parse(localStorage.getItem('motoboy-rota-4')); g.minhas[0].saiu_em = '2020-01-01 10:00:00'; g.fila = [{ id, vez: 'x', resultado: 'voltou', motivo: 'Teste' }]; g.esperando = [{ ...g.minhas[0], aberta_em: '2020-01-01 09:00:00' }]; localStorage.setItem('motoboy-rota-4', JSON.stringify(g)); }, v.id);
  await a.pagina.reload(); await a.ver('1 entrega guardada no celular');
  const g = JSON.parse(await a.pagina.evaluate(() => localStorage.getItem('motoboy-rota-4'))); assert.deepEqual(g.minhas, []); assert.deepEqual(g.esperando, []); assert.equal(g.fila.length, 1);
});

test('aplicativo Android: guarda os arquivos da tela ao sair e solta ao terminar', async (t) => {
  const a = await iniciar(t);
  await a.pagina.addInitScript(() => { window.pedidosAoApp = []; window.TelasAndroid = { guardar: (x) => { window.pedidosAoApp.push(JSON.parse(x)); return true; }, soltar: () => window.pedidosAoApp.push('soltar') }; }); await a.pagina.reload();
  const v = await a.pedido('Rua do Centro', '100', { forma: 2 });
  await a.pagina.getByRole('checkbox').click(); await a.botao('Sair com 1 pedido').click(); await a.ver('Rota guardada no celular. Pode sair.');
  const lista = (await a.pagina.evaluate(() => window.pedidosAoApp))[0];
  for (const f of ['/', '/base.css', '/app.js', '/base.js', '/lib/preact.js', '/paginas/motoboy.js', '/paginas/motoboy-guardado.js', '/paginas/motoboy-comanda.js', '/leitor.js']) assert.ok(lista.includes(f), f);
  assert.ok(!lista.some((x) => x.startsWith('/api'))); await foto(a, 'motoboy-aplicativo');
  await a.botao('Cheguei').click(); await a.botao('Entreguei').click(); await a.botao('Pagou de outro jeito').click(); await foto(a, 'motoboy-outra-forma'); await a.botao('Dinheiro').click(); await a.ver('Acerte no caixa');
  await a.pagina.waitForFunction(() => window.pedidosAoApp.includes('soltar')); assert.equal((await no(a, v.id)).motoboy.forma, 'Dinheiro'); assert.equal((await no(a, v.id)).pagamento_previsto, 'Dinheiro');
  assert.equal(await a.pagina.evaluate(() => Object.keys(localStorage).filter((x) => x.startsWith('motoboy-rota')).length), 0);
  assert.deepEqual(a.erros, []);
});

test('motoboy: só vê o que é dele, e dois não levam o mesmo pedido', async (t) => {
  const a = await iniciar(t);
  const pessoa = async (usuario, senha) => { let cookie = ''; const x = async (metodo, rota, corpo) => { const r = await fetch(a.url + '/api' + rota, { method: metodo, headers: { ...(metodo === 'POST' ? { 'Content-Type': 'application/json' } : {}), cookie }, body: metodo === 'POST' ? JSON.stringify(corpo || {}) : undefined }); const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; return { s: r.status, j: await r.json() }; }; await x('POST', '/entrar', { usuario, senha }); return x; };
  const m1 = await pessoa('motoboy', SENHAS.motoboy), novo = await a.admin('POST', '/usuarios', { nome: 'Outro', papel: 'motoboy' }), m2 = await pessoa(novo.usuario, novo.senha); await m2('POST', '/minha-senha', { senha: 'panela azul 55' });
  const garcom = await pessoa('garcom', SENHAS.garcom);
  for (const r of ['/mesas', '/cardapio', '/clientes', '/vendas/1', '/entregas', '/caixa', '/ajustes', '/mapa']) assert.equal((await m1('GET', r)).s, 403, r);
  assert.equal((await garcom('GET', '/motoboy')).s, 403);
  const v = await a.pedido('Rua do Centro', '100');
  assert.equal((await m1('POST', '/motoboy/' + v.id, { resultado: 'entregue', forma_id: 1 })).s, 409); // ainda não saiu com ele
  assert.equal((await m1('POST', '/motoboy/sair', { pedidos: [v.id] })).s, 200); assert.equal((await m1('POST', '/motoboy/sair', { pedidos: [v.id] })).s, 200); // toque duplo
  const r = await m2('POST', '/motoboy/sair', { pedidos: [v.id] }); assert.equal(r.s, 409); assert.match(r.j.erro, /já saiu com Motoboy/);
  assert.equal((await m2('GET', '/motoboy')).j.esperando.length, 0); assert.equal((await m2('POST', '/motoboy/' + v.id, { resultado: 'entregue', forma_id: 1 })).s, 409);
  assert.equal((await m1('POST', '/motoboy/' + v.id, { resultado: 'entregue', forma_id: 999 })).s, 400);
  for (let i = 0; i < 2; i++) assert.deepEqual((await m1('POST', '/motoboy/' + v.id, { resultado: 'entregue', em: '1999-01-01 00:00:00' })).j, {}); // repetido não muda nada
  assert.notEqual((await no(a, v.id)).motoboy.resultado_em, '1999-01-01 00:00:00'); assert.equal((await no(a, v.id)).motoboy.forma, 'Dinheiro'); // a do pedido
  // Cancelado enquanto ele estava na rua: é avisado, e nada trava
  const c = await a.pedido('Rua do Centro', '20'); await m1('POST', '/motoboy/sair', { pedidos: [c.id] }); await a.admin('POST', `/vendas/${c.id}/cancelar`, { motivo: 'Teste' });
  assert.match((await m1('POST', '/motoboy/' + c.id, { resultado: 'entregue', forma_id: 1 })).j.aviso, /cancelado/);
});

test('Ajustes: escolhe a cidade, baixa o mapa e confere o endereço do restaurante', async (t) => {
  const a = await iniciar(t, { papel: 'admin', largura: 1280, altura: 800 });
  await a.pagina.locator('.lado').waitFor(); await a.pagina.evaluate(() => { location.hash = 'ajustes/mapa'; });
  await a.botao('Escolher a cidade').click(); await a.pagina.getByRole('combobox').nth(1).selectOption({ label: 'Cidade de Teste' });
  await a.botao('Baixar o mapa desta cidade').click(); await a.ver('Cidade de Teste - RS');
  await a.pagina.getByLabel('Rua', { exact: true }).fill('Rua do Centro'); await a.pagina.getByLabel('Número', { exact: true }).fill('10'); await a.pagina.getByLabel('Bairro', { exact: true }).fill('Centro');
  await a.botao('Salvar').click(); await a.ver('Achamos o restaurante no mapa.'); await foto(a, 'ajustes-mapa');
  assert.deepEqual(a.erros, []);
});

test('sem conexão: abre a lista guardada, sai, chega e entrega; os horários chegam certos depois', async (t) => {
  const a = await iniciar(t), longe = await a.pedido('Avenida Sete de Setembro', '100', { bairro: 'Jardim Teste' }), perto = await a.pedido('Rua do Centro', '100');
  await a.pagina.getByRole('checkbox').nth(1).waitFor(); await a.pagina.waitForTimeout(300);
  // Só do pedido escolhido o celular guarda nome, telefone, recado e itens
  const guardado = () => a.pagina.evaluate(() => JSON.parse(localStorage.getItem('motoboy-rota-4')).esperando.map((p) => [p.id, !!p.telefone, !!p.cliente, p.itens.length, !!p.endereco]));
  assert.deepEqual(await guardado(), [[perto.id, false, false, 0, true], [longe.id, false, false, 0, true]]);
  await a.pagina.getByRole('checkbox', { name: 'Pedido ' + longe.id }).click(); assert.deepEqual(await guardado(), [[perto.id, false, false, 0, true], [longe.id, true, true, 1, true]]);
  let respostas = 0; const cair = (r) => r.abort(), semResposta = async (r) => { await r.fetch(); await r.abort(); respostas++; }; // chega no caixa, mas a resposta se perde
  await a.pagina.route('**/api/**', cair); await a.pagina.reload(); await a.ver(/Sem conexão com o restaurante. Esta é a lista das/); await a.semRolar(); await foto(a, 'motoboy-lista-sem-rede');
  await a.pagina.getByRole('checkbox', { name: 'Pedido ' + perto.id }).click(); // o outro continua marcado
  await a.botao('Sair com 2 pedidos').click(); await a.ver('Sua rota: faltam 2 entregas'); await a.ver('aparecem quando a conexão voltar');
  const agora = a.pagina.getByRole('region', { name: 'Entrega de agora' }); await agora.getByText('Rua do Centro, 100').waitFor(); // o mais perto primeiro
  await a.botao('Cheguei').click(); await agora.getByText('Chegou às').waitFor(); assert.equal((await no(a, perto.id)).motoboy, null);
  // Tudo aconteceu há um tempo, e o relógio do celular está 3 horas adiantado
  await a.pagina.evaluate(() => {
    const mais = (t, min) => { const d = new Date(new Date(t.replace(' ', 'T')).getTime() + min * 60000), z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`; };
    const g = JSON.parse(localStorage.getItem('motoboy-rota-4')), muda = (k) => { const [id, t] = k.split('@'); return `${id}@${mais(t, 150)}`; };
    g.fila = g.fila.map((f) => ({ ...f, vez: muda(f.vez), em: mais(f.em, f.tipo ? 150 : 170) })); g.minhas = g.minhas.map((p) => ({ ...p, saiu_em: mais(p.saiu_em, 150), chegou_em: p.chegou_em && mais(p.chegou_em, 170) })); localStorage.setItem('motoboy-rota-4', JSON.stringify(g));
    });
  a.servidor.banco.executar("UPDATE vendas SET aberta_em = datetime('now', 'localtime', '-2 hours')");
  await a.pagina.addInitScript(() => { const D = Date; window.Date = class extends D { constructor(...x) { super(...(x.length ? x : [D.now() + 3 * 36e5])); } static now() { return D.now() + 3 * 36e5; } }; });
  a.pagina.on('dialog', (d) => d.accept()); await a.pagina.reload(); await a.ver('Sua rota: faltam 2 entregas'); await agora.getByText('Chegou às').waitFor();
  // A conexão volta ruim: o caixa recebe, mas o celular não fica sabendo. Depois volta de vez.
  await a.pagina.unroute('**/api/**'); await a.pagina.route('**/api/motoboy/sair', semResposta); await a.pagina.evaluate(() => window.dispatchEvent(new Event('online')));
  while (!respostas) await a.pagina.waitForTimeout(50);
  await a.pagina.unroute('**/api/motoboy/sair'); await a.pagina.evaluate(() => window.dispatchEvent(new Event('online')));
  await a.pagina.waitForFunction(() => !JSON.parse(localStorage.getItem('motoboy-rota-4')).fila.length, null, { timeout: 20000 });
  const m = (await no(a, perto.id)).motoboy, min = (x) => (Date.now() - new Date(x.replace(' ', 'T'))) / 60000;
  assert.ok(Math.abs(min(m.saiu_em) - 30) < 1.5, m.saiu_em); assert.ok(Math.abs(min(m.chegou_em) - 10) < 1.5, m.chegou_em); // saiu há 30 minutos, chegou há 10
  await a.ver('Sua rota: faltam 2 entregas'); await agora.getByText('Rua do Centro, 100').waitFor(); await agora.getByText('Chegou às').waitFor(); // nada se perdeu na tela
  await agora.getByText('X-Burger').waitFor(); await agora.getByRole('link', { name: /^Ligar/ }).waitFor(); // o resto do pedido chegou com a conexão
  await a.botao('Entreguei').click(); await a.botao('Sim, entreguei').click(); await a.ver('Sua rota: falta 1 entrega'); await a.pagina.waitForTimeout(500);
  assert.equal((await no(a, perto.id)).motoboy.resultado, 'entregue'); assert.equal((await no(a, longe.id)).motoboy.nome, 'Motoboy'); assert.deepEqual(a.erros, []);
});

test('sem conexão: se outro motoboy já levou, o aviso fica na tela até ele ler', async (t) => {
  const a = await iniciar(t), v = await a.pedido('Rua do Centro', '100'); await a.pagina.getByRole('checkbox').waitFor(); await a.pagina.waitForTimeout(300);
  await a.pagina.route('**/api/**', (r) => r.abort()); await a.pagina.getByRole('checkbox').click(); await a.botao('Sair com 1 pedido').click(); await a.ver('Sua rota: falta 1 entrega');
  await a.botao('Cheguei').click(); await a.botao('Entreguei').click(); await a.botao('Sim, entreguei').click(); await a.ver('1 entrega guardada');
  const b = a.servidor.banco; b.executar("INSERT INTO funcionarios (nome, papel, pin_hash) VALUES ('Outro', 'motoboy', 'z')"); b.executar("INSERT INTO entregas_motoboy (venda_id, funcionario_id, saiu_em) VALUES (?, 5, '2026-12-28 20:00:00')", v.id); b.executar("UPDATE vendas SET entrega_status = 'rua' WHERE id = ?", v.id);
  await a.pagina.unroute('**/api/**'); await a.pagina.evaluate(() => window.dispatchEvent(new Event('online')));
  await a.ver(/já saiu com Outro.*Você marcou que entregou.*Fale com o caixa/); await foto(a, 'motoboy-aviso'); assert.equal((await no(a, v.id)).motoboy.nome, 'Outro');
  await a.pagina.reload(); await a.ver(/já saiu com Outro/); await a.botao('Entendi').click(); await a.pagina.getByText(/já saiu com Outro/).waitFor({ state: 'detached' });
  assert.deepEqual(a.erros, []);
});

// ---------- Escanear a comanda ----------
const papel = (texto) => QRCode.toBuffer(texto, { width: 500, margin: 4, errorCorrectionLevel: 'M' });
const marcado = (a, v) => a.pagina.getByRole('checkbox', { name: 'Pedido ' + v.id, checked: true, includeHidden: true }).waitFor({ state: 'attached' });

test('escanear por foto (navegador sem https) e pelo número', async (t) => {
  const a = await iniciar(t); await a.pagina.addInitScript(() => Object.defineProperty(window, 'isSecureContext', { value: false })); await a.pagina.reload();
  const um = await a.pedido('Rua do Centro', '100'), dois = await a.pedido('Rua do Centro', '20'); await a.pagina.getByRole('checkbox').nth(1).waitFor();
  await a.botao('Escanear comandas').click(); await a.botao('Tirar foto da comanda').waitFor(); assert.equal(await a.pagina.getByRole('link', { name: 'Usar o aplicativo' }).count(), 0); await foto(a, 'escanear-foto'); await a.semRolar();
  const tirar = async (texto) => a.pagina.locator('input[type=file]').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: await papel(texto) });
  await tirar('https://www.google.com/maps/dir/?api=1&destination=Rua'); await a.ver(/Este é o código do mapa/); await tirar('https://site.com/#levar-x'); await a.ver('Este código não é de uma comanda de entrega.');
  await tirar('https://site.com'); await a.ver('Este código não é de uma comanda de entrega.');
  await a.pagina.locator('input[type=file]').setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('nada') }); await a.ver(/Não achei o código/);
  await tirar('http://192.168.0.10:8090/#levar-' + um.id); await a.ver(`Pedido ${um.id} marcado. 1 no total.`); await marcado(a, um);
  await tirar('MC-PEDIDO:' + um.id); await a.ver(`Pedido ${um.id} marcado. 1 no total.`); // de novo não desmarca, e a comanda antiga ainda vale
  const numero = a.pagina.getByLabel('Ou digite o número do pedido');
  await numero.fill('999'); await a.botao('Marcar').click(); await a.ver('O pedido 999 não está esperando entrega.');
  await numero.fill(String(dois.id)); await numero.press('Enter'); await a.ver(`Pedido ${dois.id} marcado. 2 no total.`); await foto(a, 'escanear-marcado');
  await a.botao('Pronto (2 pedidos)').click(); await a.botao('Sair com 2 pedidos').click(); await a.ver('Sua rota: faltam 2 entregas');
  assert.deepEqual(a.erros, []);
});

test('câmera comum do celular: o link abre o programa com o pedido marcado', async (t) => {
  const a = await iniciar(t), p = a.pagina, um = await a.pedido('Rua do Centro', '100'), dois = await a.pedido('Rua do Centro', '20'), url = new URL(p.url()).origin;
  // Já entrou: marca, soma o segundo e não marca de novo ao atualizar a página
  await p.goto('about:blank'); await p.goto(`${url}/#levar-${um.id}`); await a.ver(`Pedido ${um.id} marcado. 1 no total.`); await marcado(a, um); assert.equal(new URL(p.url()).hash, '');
  await p.evaluate((x) => location.replace('#levar-' + x), dois.id); await a.ver(`Pedido ${dois.id} marcado. 2 no total.`); await foto(a, 'levar-marcado');
  await p.getByRole('checkbox', { name: 'Pedido ' + um.id }).click(); await p.reload(); await a.botao('Sair com 1 pedido').click(); await a.ver('Sua rota: falta 1 entrega');
  // Já está na rua e lê mais uma: volta para a lista, com ela marcada
  await p.evaluate((x) => location.replace('#levar-' + x), um.id); await marcado(a, um); await a.botao('Sair com 1 pedido').waitFor();
  await p.evaluate(() => location.replace('#levar-999')); await a.ver('O pedido 999 não está esperando entrega.'); assert.deepEqual(a.erros, []);
});

test('câmera comum sem ter entrado: pede para entrar e depois marca', async (t) => {
  const a = await iniciar(t), v = await a.pedido('Rua do Centro', '100'), url = new URL(a.pagina.url()).origin, c = await a.pagina.context().browser().newContext({ viewport: { width: 360, height: 640 }, userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/130.0 Mobile' }), p = await c.newPage();
  await p.route('**/api/inicio', async (r) => { const x = await r.fetch(); await r.fulfill({ response: x, json: { ...(await x.json()), apk: true } }); });
  await p.goto(`${url}/#levar-${v.id}`); await p.getByText(`Entre para levar o pedido ${v.id}.`).waitFor(); assert.equal(await p.getByRole('dialog').count(), 0);
  assert.equal(await p.getByRole('link', { name: 'Abrir no aplicativo' }).getAttribute('href'), `mesaechapa://vincular?endereco=${encodeURIComponent(url)}&levar=${v.id}`);
  if (process.env.CAPTURAS) await p.screenshot({ path: `${process.env.CAPTURAS}/levar-entrar.png` });
  await p.getByLabel('Usuário').fill('motoboy'); await p.getByLabel('Senha', { exact: true }).fill(SENHAS.motoboy); await p.getByRole('button', { name: 'Entrar', exact: true }).click();
  await p.getByText(`Pedido ${v.id} marcado. 1 no total.`).waitFor(); await p.getByRole('checkbox', { name: 'Pedido ' + v.id, checked: true }).waitFor(); await c.close();
});

test('escanear com a câmera ao vivo (navegador com https)', async (t) => {
  const a = await iniciar(t), v = await a.pedido('Rua do Centro', '100'); await a.pagina.getByRole('checkbox').waitFor();
  await a.pagina.evaluate(async (dados) => {
    const imagem = new Image(); imagem.src = dados; await imagem.decode();
    const q = document.createElement('canvas'); q.width = 1280; q.height = 720; const x = q.getContext('2d'); window.parou = 0;
    setInterval(() => { x.fillStyle = '#987'; x.fillRect(0, 0, 1280, 720); x.save(); x.translate(640, 360); x.rotate(0.3); x.drawImage(imagem, -170, -170, 340, 340); x.restore(); }, 50); // papel torto e longe
    navigator.mediaDevices.getUserMedia = async () => { const s = q.captureStream(20), p = s.getTracks()[0], antigo = p.stop.bind(p); p.stop = () => { window.parou++; antigo(); }; return s; };
  }, 'data:image/png;base64,' + (await papel('MC-PEDIDO:' + v.id)).toString('base64'));
  await a.botao('Escanear comandas').click(); await a.ver(`Pedido ${v.id} marcado. 1 no total.`); await foto(a, 'escanear-ao-vivo'); await a.semRolar();
  await a.botao('Pronto (1 pedido)').click(); await a.pagina.waitForFunction(() => window.parou === 1); // a câmera desliga
  await a.botao('Sair com 1 pedido').waitFor(); assert.deepEqual(a.erros, []);
});

test('escanear no aplicativo Android: a câmera é dele, e a versão antiga pede para baixar de novo', async (t) => {
  const a = await iniciar(t);
  await a.pagina.addInitScript(() => { window.TelasAndroid = { guardar: () => true, soltar: () => true }; window.noApp = []; if (!localStorage.antigo) window.CameraAndroid = { abrir: () => window.noApp.push('abrir'), mostrar: (x, ok) => window.noApp.push([x, ok]), fechar: () => window.noApp.push('fechar') }; }); await a.pagina.reload();
  const v = await a.pedido('Rua do Centro', '100'); await a.pagina.getByRole('checkbox').waitFor();
  const contar = (nome, detail) => a.pagina.evaluate(([n, d]) => window.dispatchEvent(new CustomEvent(n, { detail: d })), [nome, detail]);
  await a.botao('Escanear comandas').click(); await a.pagina.waitForFunction(() => window.noApp[0] === 'abrir');
  await contar('codigo', 'MC-PEDIDO:' + v.id); await a.pagina.waitForFunction(() => window.noApp.length === 2); await marcado(a, v);
  assert.deepEqual((await a.pagina.evaluate(() => window.noApp))[1], [`Pedido ${v.id} marcado. 1 no total.`, true]);
  await contar('camera-fechou', ''); await a.pagina.getByRole('dialog').waitFor({ state: 'detached' });
  await a.botao('Escanear comandas').click(); await a.pagina.waitForFunction(() => window.noApp.at(-1) === 'abrir'); await contar('camera-erro', 'Sem permissão'); await a.ver('Sem permissão'); await a.botao('Abrir a câmera de novo').click(); await a.pagina.waitForFunction(() => window.noApp.filter((x) => x === 'abrir').length === 3); await a.pagina.getByLabel('Ou digite o número do pedido').waitFor(); await a.botao('Pronto (1 pedido)').click();
  await a.pagina.evaluate(() => { localStorage.antigo = 1; }); await a.pagina.reload(); await a.botao('Escanear comandas').click(); await a.ver(/baixe de novo o aplicativo/);
  assert.deepEqual(a.erros, []);
});

test('janela da câmera do aplicativo: lê o código e mostra a resposta', async (t) => {
  const a = await iniciar(t), assets = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'assets'), telas = path.join(__dirname, '..', 'telas'), p = await a.pagina.context().newPage(), origem = 'https://leitor.mesaechapa.invalid';
  const arquivos = { '/leitor.html': path.join(assets, 'leitor.html'), '/leitor-app.js': path.join(assets, 'leitor-app.js'), '/leitor.js': path.join(telas, 'leitor.js'), '/lib/jsqr.js': path.join(telas, 'lib', 'jsqr.js') };
  await p.route(origem + '/**', (r) => { const f = arquivos[new URL(r.request().url()).pathname]; return f ? r.fulfill({ contentType: f.endsWith('.js') ? 'text/javascript' : 'text/html', body: fs.readFileSync(f) }) : r.fulfill({ body: '' }); });
  await p.addInitScript((dados) => {
    window.lidos = []; window.Leitor = { leu: (x) => window.lidos.push(x), pronto: () => window.lidos.push('pronto'), falhou: () => window.lidos.push('falhou') };
    navigator.mediaDevices.getUserMedia = async () => { const i = new Image(); i.src = dados; await i.decode(); const q = document.createElement('canvas'); q.width = q.height = 700; const x = q.getContext('2d'); setInterval(() => x.drawImage(i, 100, 100), 50); return q.captureStream(20); };
  }, 'data:image/png;base64,' + (await papel('MC-PEDIDO:7')).toString('base64'));
  await p.goto(origem + '/leitor.html'); await p.waitForFunction(() => window.lidos.length === 1); await p.evaluate(() => window.mostrar('Pedido 7 marcado.', true)); await p.locator('#aviso.certo', { hasText: 'Pedido 7 marcado.' }).waitFor();
  await p.getByRole('button', { name: 'Pronto' }).click(); assert.deepEqual(await p.evaluate(() => window.lidos), ['MC-PEDIDO:7', 'pronto']);
});

test('sem o endereço do restaurante: diz o que falta, e o pedido que já estava na lista ganha a distância depois', async (t) => {
  const a = await iniciar(t), onde = (rua) => a.admin('POST', '/ajustes', { origem_rua: rua, origem_numero: rua && '10', origem_bairro: '' }); await onde('');
  await a.pedido('Rua do Centro', '200'); const semMapa = await a.pedido('Rua Inexistente', '1', { bairro: 'Outro Lugar' });
  await a.ver(/Falta o endereço do restaurante\. O gestor arruma no computador, em Ajustes, Mapa das entregas\./); await foto(a, 'falta-endereco'); await a.semRolar();
  await a.pagina.getByRole('checkbox', { name: 'Pedido ' + semMapa.id }).waitFor(); // a lista chega um pouco depois do aviso
  assert.equal(await a.pagina.getByText('Sem posição no mapa').count(), 1); // só no endereço que não está mesmo no mapa
  assert.match(await a.pagina.getByRole('checkbox', { name: 'Pedido ' + semMapa.id }).innerText(), /Sem posição no mapa/);
  await onde('Rua Que Nao Existe Mesmo'); await a.ver(/O endereço do restaurante não foi achado no mapa\./);
  await onde('Rua do Centro'); await a.ver('0,2 km do restaurante'); assert.equal(await a.pagina.getByText(/Ainda não dá para ordenar/).count(), 0);
  assert.deepEqual(a.erros, []);
});

// ---------- Bairros da cidade ----------
test('bairros: traz os da cidade sem mexer nos já cadastrados', async (t) => {
  const a = await iniciar(t), antes = await a.admin('GET', '/bairros'), tinha = antes.find((b) => b.nome === 'Centro');
  const lista = (await a.admin('GET', '/mapa/bairros')).bairros;
  assert.deepEqual(lista.map((b) => [b.nome, b.ruas]), [['Centro Histórico', 3], ['Jardim Teste', 1], ['Longe', 1]]); assert.ok(lista[0].km < lista[2].km);
  await a.admin('POST', '/cadastro/bairros', { nome: 'Jardim  teste', taxa: 1234 }); // escrito de outro jeito: é o mesmo bairro
  assert.deepEqual(await a.admin('POST', '/mapa/bairros', { taxa: 700, bairros: [...lista.map((b) => b.chave), 'INVENTADO'] }), { novos: 2 });
  assert.deepEqual(await a.admin('POST', '/mapa/bairros', { taxa: 900, bairros: lista.map((b) => b.chave) }), { novos: 0 });
  const depois = await a.admin('GET', '/bairros'); assert.equal(depois.length, antes.length + 3); assert.equal(depois.find((b) => b.id === tinha.id).taxa, tinha.taxa);
  assert.equal(depois.filter((b) => /jardim\s+teste/i.test(b.nome)).map((b) => b.taxa).join(), '1234');
  await assert.rejects(a.admin('POST', '/bairros/taxas', { taxas: [{ id: tinha.id, taxa: 1 }, { id: 9999, taxa: 5 }] }), /não encontrado/); assert.equal((await a.admin('GET', '/bairros')).find((b) => b.id === tinha.id).taxa, tinha.taxa); // tudo ou nada
  await assert.rejects(a.admin('POST', '/bairros/taxas', { taxas: [{ id: tinha.id, taxa: -1 }] }));
  assert.deepEqual((await a.admin('GET', '/mapa/ruas?bairro=LONGE')).map((r) => r.nome), ['Rua A']); assert.equal((await a.admin('GET', '/mapa/ruas?q=dr%20flores'))[0].bairro, 'Centro Histórico');
});

test('Ajustes: traz os bairros, ajusta as taxas na lista e acha o bairro pela rua', async (t) => {
  const a = await iniciar(t, { papel: 'admin', largura: 1280, altura: 720 }); await a.pagina.locator('.lado').waitFor(); await a.pagina.evaluate(() => { location.hash = 'ajustes/bairros'; });
  await a.botao('Trazer da cidade').click(); await a.botao('Escolher a cidade').waitFor(); await foto(a, 'bairros-sem-cidade'); await a.botao('Fechar').click();
  await a.admin('POST', '/mapa/baixar', { uf: 'RS', codigo: CIDADE }); while (!(await a.admin('GET', '/mapa')).mapa) await a.pagina.waitForTimeout(20);
  await a.admin('POST', '/ajustes', { origem_rua: 'Rua do Centro', origem_numero: '10', origem_bairro: 'Centro' }); await a.pagina.reload();
  await a.botao('Trazer da cidade').click(); await a.ver('Bairros de Cidade de Teste'); assert.ok(await a.botao('Digite a taxa para começar').isDisabled());
  await a.pagina.getByLabel('Taxa para começar (R$)').fill('6'); await a.pagina.getByRole('checkbox', { name: /^Longe/ }).uncheck(); await foto(a, 'bairros-trazer');
  await a.botao('Trazer 2 bairros').click(); const taxa = a.pagina.getByLabel('Taxa de Jardim Teste'); await taxa.waitFor(); assert.equal(await taxa.inputValue(), '6,00');
  assert.equal(await a.botao(/^Salvar/, false).count(), 0); await taxa.fill('9,5'); await a.pagina.getByLabel('Taxa de Centro Histórico').fill('x'); assert.ok(await a.botao('Confira os valores').isDisabled());
  await a.pagina.getByLabel('Taxa de Centro Histórico').fill('0'); await foto(a, 'bairros-lista'); await a.botao('Salvar 2 taxas').click(); await a.botao(/^Salvar/, false).waitFor({ state: 'detached' });
  const b = await a.admin('GET', '/bairros'); assert.equal(b.find((x) => x.nome === 'Jardim Teste').taxa, 950); assert.equal(b.find((x) => x.nome === 'Centro Histórico').taxa, 0);
  await a.pagina.getByLabel('Procurar bairro ou rua').fill('sete de set'); await a.ver('Avenida Sete de Setembro'); await a.ver('Jardim Teste, R$ 9,50'); await a.pagina.getByLabel('Procurar bairro ou rua').fill('');
  await a.botao('Mais perto').click(); await a.botao('Ver as ruas de Jardim Teste').click(); await a.pagina.getByRole('dialog').getByText('Avenida Sete de Setembro').waitFor(); await foto(a, 'bairros-ruas'); await a.botao('Fechar').click();
  await a.pagina.setViewportSize({ width: 360, height: 640 }); await a.semRolar(); await foto(a, 'bairros-celular'); await a.botao('Trazer da cidade').click(); await a.pagina.getByRole('checkbox', { name: /^Longe/ }).waitFor(); await foto(a, 'bairros-trazer-celular'); await a.semRolar();
  assert.deepEqual(a.erros, []);
});

// ---------- Mais de uma cidade ----------
const baixarTudo = async (a) => { while ((await a.admin('GET', '/mapa')).baixando !== null) await new Promise((ok) => setTimeout(ok, 20)); };

test('mapa: várias cidades, uma por arquivo, em fila; tirar uma não mexe na outra', async () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'mapas-')), arq = path.join(pasta, 'mapa.db'), m = criarMapa(arq, { buscar: ibgeFalso() });
  const um = m.baixar('RS', CIDADE), dois = m.baixar('RS', VIZINHA); assert.throws(() => m.baixar('RS', VIZINHA), /já está/); assert.deepEqual(m.situacao().fila, ['Vizinha']);
  await um.pronto; await dois.pronto; assert.equal(m.situacao().baixando, null); assert.deepEqual(m.situacao().mapas.map((x) => x.rotulo), ['Cidade de Teste - RS', 'Vizinha - RS']);
  const achar = (cidade) => m.localizar({ rua: 'Rua do Centro', numero: '1010', bairro: 'Centro', cidade });
  assert.ok(achar('Vizinha - RS').lat < -30.1); assert.ok(achar('').lat > -30.1); assert.ok(achar('CIDADE DE TESTE - RS').lat > -30.1); assert.equal(achar('Outra - RS'), null);
  await m.baixar('RS', CIDADE).pronto; m.fechar(); assert.deepEqual(fs.readdirSync(pasta).sort(), ['mapa-4388888.db', 'mapa.db']);
  const n = criarMapa(arq, { buscar: ibgeFalso() }); assert.equal(n.situacao().mapas.length, 2); n.tirar('Vizinha - RS'); assert.deepEqual(n.situacao().mapas.map((x) => x.cidade), ['Cidade de Teste']); assert.deepEqual(fs.readdirSync(pasta), ['mapa.db']);
  assert.throws(() => n.tirar(''), /não encontrada/); n.fechar(); fs.rmSync(pasta, { recursive: true });
});

test('mapa: acha o bairro pela rua, mesmo escrita de outro jeito, e não chuta na dúvida', async () => {
  const m = criarMapa(':memory:', { buscar: ibgeFalso() }); assert.deepEqual(m.sugerir({ rua: 'Rua do Centro' }), { certo: false, opcoes: [] }); await m.baixar('RS', CIDADE).pronto; await m.baixar('RS', VIZINHA).pronto;
  const ver = (rua, numero, cidade) => { const r = m.sugerir({ rua, numero, cidade }); return [r.certo, ...r.opcoes.map((o) => `${o.rua}, ${o.bairro}, ${o.cidade.slice(0, 3)}`)]; };
  const flores = [true, 'Rua Doutor Flores da Cunha, Centro Histórico, Cid'], sete = [true, 'Avenida Sete de Setembro, Jardim Teste, Cid'];
  for (const x of ['R. Dr. Flores da Cunha', 'flores da cunha', 'rua flores da cuhna', 'Rua Flores Cunha', 'cunha']) assert.deepEqual(ver(x), flores, x);
  for (const x of ['Av 7 de setembro', 'av. sete setembro', 'setembro']) assert.deepEqual(ver(x), sete, x);
  assert.deepEqual(ver('flor'), [false, flores[1]]); assert.deepEqual(ver('florez cunh'), [false, flores[1]]); // pedaço do nome: só sugere
  const [certo, ...duas] = ver('Rua do Centro'); assert.equal(certo, false); assert.equal(duas.length, 2);           // a rua existe nas duas cidades
  assert.deepEqual(ver('Rua do Centro', '1010').slice(0, 2), [true, 'Rua do Centro, Centro, Viz']); assert.match(ver('Rua do Centro', '100')[1], /Cid$/); // o número resolve
  assert.equal(ver('Rua A', '50')[0], false); assert.equal(ver('Rua A').length, 3);                                  // dois bairros com o mesmo número
  assert.deepEqual(ver('Rua do Centro', '', 'Vizinha - RS'), [true, 'Rua do Centro, Centro, Viz']); assert.deepEqual(ver('zzzz'), [false]); assert.deepEqual(ver(''), [false]); m.fechar();
});

test('duas cidades com Centro: taxa, comanda e rota certas; trocar a cidade do restaurante não mistura', async (t) => {
  const a = await iniciar(t); await a.admin('POST', '/mapa/baixar', { uf: 'RS', codigo: VIZINHA }); await baixarTudo(a); const V = 'Vizinha - RS', T = 'Cidade de Teste - RS';
  assert.equal((await a.admin('GET', '/mapa')).principal, T);
  assert.deepEqual(await a.admin('POST', '/mapa/bairros', { cidade: V, taxa: 1500, bairros: ['CENTRO', 'JARDIM TESTE'] }), { novos: 2 });
  const lista = await a.admin('GET', '/bairros'), daqui = lista.find((b) => b.rotulo === 'Centro'), la = lista.find((b) => b.rotulo === 'Centro, Vizinha'); assert.equal(daqui.taxa, 500); assert.equal(la.taxa, 1500);
  const rua = await a.admin('GET', '/rua?rua=rua%20do%20centro&numero=1010'); assert.equal(rua.certo, true); assert.equal(rua.opcoes[0].id, la.id); assert.equal(rua.opcoes[1].id, daqui.id); // "Centro Histórico" do mapa é o "Centro" do cadastro
  const c = await a.admin('POST', '/clientes', { nome: 'De Fora', telefone: '51988887777', endereco: { rua: 'Rua do Centro', numero: '1010', bairro_id: la.id, complemento: 'Casa 2' } }); assert.equal(c.enderecos[0].bairro, 'Centro, Vizinha');
  const v = await a.admin('POST', '/vendas', { chave: chave(), tipo: 'entrega', cliente_id: c.id, endereco_id: c.enderecos[0].id, forma_id: 1, itens: [{ produto_id: 1, qtd: 1 }] });
  assert.equal(v.taxa_entrega, 1500); assert.equal(v.endereco, 'Rua do Centro, 1010 - Casa 2 - Centro, Vizinha');
  const perto = await a.pedido('Rua do Centro', '100'); await a.pagina.getByRole('checkbox').nth(1).waitFor(); await a.pagina.getByRole('checkbox', { name: 'Pedido ' + v.id }).click(); await a.botao('Sair com 1 pedido').click();
  const google = new URL(await a.pagina.getByRole('link', { name: 'Abrir no Google Maps' }).getAttribute('href')); assert.equal(google.searchParams.get('destination'), 'Rua do Centro, 1010, Centro, Vizinha - RS');
  await a.ver(/^2\d,\d km do restaurante|^2\d km do restaurante/);
  // O restaurante na verdade fica na outra cidade
  await a.admin('POST', '/mapa/principal', { cidade: V }); const depois = await a.admin('GET', '/bairros');
  assert.equal(depois.find((b) => b.id === la.id).cidade, ''); assert.equal(depois.find((b) => b.id === daqui.id).rotulo, 'Centro, Cidade de Teste'); assert.deepEqual(depois.map((b) => b.taxa).sort(), lista.map((b) => b.taxa).sort());
  assert.equal(a.servidor.banco.um('SELECT cidade FROM vendas WHERE id = ?', perto.id).cidade, T); await a.admin('POST', '/mapa/principal', { cidade: T });
  // Tirar uma cidade leva os bairros dela, menos o que tem cliente
  await assert.rejects(a.admin('POST', '/mapa/tirar', { cidade: T }), /cidade do restaurante/); assert.deepEqual(await a.admin('POST', '/mapa/tirar', { cidade: V }), { bairros: 1 });
  assert.deepEqual((await a.admin('GET', '/bairros')).filter((b) => b.cidade).map((b) => b.id), [la.id]); assert.deepEqual(a.erros, []);
});

const lista = (p, nome) => p.locator('label.campo', { hasText: new RegExp('^' + nome) }).locator('select').last(); // a da janela de cima
test('Ajustes: traz duas cidades, filtra as taxas por cidade e pesquisa', async (t) => {
  const a = await iniciar(t, { papel: 'admin', largura: 1280, altura: 720 }), p = a.pagina; await p.locator('.lado').waitFor(); await p.evaluate(() => { location.hash = 'ajustes/bairros'; });
  await a.botao('Trazer da cidade').click(); await a.botao('Escolher a cidade').click(); await lista(p, 'Cidade').selectOption(CIDADE); await a.botao('Baixar o mapa desta cidade').click();
  await a.ver('Bairros de Cidade de Teste'); await p.getByLabel('Taxa para começar (R$)').fill('6'); await a.botao('Trazer 3 bairros').click(); await p.getByRole('dialog').waitFor({ state: 'detached' });
  assert.equal(await lista(p, 'Cidade').count(), 0); // uma cidade só: sem filtro
  await a.botao('Trazer da cidade').click(); await a.botao('Outra cidade').click(); await a.botao('Escolher a cidade').click(); await lista(p, 'Cidade').selectOption(VIZINHA); await a.botao('Baixar o mapa desta cidade').click();
  await a.botao('Digite a taxa para começar').waitFor(); await p.getByLabel('Taxa para começar (R$)').fill('12'); await foto(a, 'cidades-trazer'); await a.botao('Trazer 2 bairros').click(); await a.ver('Todos os bairros desta cidade já estão na sua lista.'); await a.botao('Fechar').click();
  const filtro = lista(p, 'Cidade'), campos = () => p.locator('.bairro').count(), total = await campos(); await foto(a, 'cidades-todas');
  await filtro.selectOption('Vizinha - RS'); assert.equal(await campos(), 2); await p.getByLabel('Taxa de Centro, Vizinha - RS').fill('15'); await a.botao('Salvar 1 taxa').click(); await p.locator('.bairro.mudou').waitFor({ state: 'detached' }); await foto(a, 'cidades-filtro');
  await filtro.selectOption(''); assert.equal(await campos(), total - 2); await filtro.selectOption('todas'); await p.getByLabel('Procurar bairro ou rua').fill('jardim'); assert.equal(await campos(), 2);
  await p.getByLabel('Procurar bairro ou rua').fill('palmeiras'); await a.ver('Jardim Teste, Vizinha - RS, R$ 12,00');
  const b = await a.admin('GET', '/bairros'); assert.equal(b.find((x) => x.rotulo === 'Centro, Vizinha').taxa, 1500); assert.equal(b.find((x) => x.rotulo === 'Centro').taxa, 500);
  await p.getByLabel('Procurar bairro ou rua').fill(''); await p.setViewportSize({ width: 360, height: 640 }); await a.semRolar(); await foto(a, 'cidades-celular'); await p.setViewportSize({ width: 1280, height: 720 });
  // Mapa das entregas: a rua do restaurante já traz o bairro
  await p.evaluate(() => { location.hash = 'ajustes/mapa'; }); await p.getByLabel('Rua', { exact: true }).fill('av 7 setembro'); await p.waitForFunction(() => [...document.querySelectorAll('input')].some((i) => i.value === 'Jardim Teste'));
  await p.getByLabel('Rua', { exact: true }).fill('Rua A'); await a.ver('Em qual bairro? Toque para preencher.'); assert.equal(await p.getByLabel('Bairro', { exact: true }).inputValue(), ''); await p.getByRole('button', { name: /^Longe/ }).click();
  assert.equal(await p.getByLabel('Bairro', { exact: true }).inputValue(), 'Longe'); assert.equal(await p.getByLabel('Rua', { exact: true }).inputValue(), 'Rua A'); await foto(a, 'cidades-mapa');
  await p.getByRole('group', { name: 'Vizinha - RS' }).getByRole('button', { name: 'Tirar' }).click(); await p.getByRole('dialog').getByRole('button', { name: 'Tirar' }).click(); await p.getByRole('group', { name: 'Vizinha - RS' }).waitFor({ state: 'detached' });
  assert.equal((await a.admin('GET', '/bairros')).some((x) => x.cidade), false); assert.deepEqual(a.erros, []);
});

test('endereço do cliente: a rua preenche o bairro e a taxa; na dúvida, mostra as opções', async (t) => {
  const a = await iniciar(t, { papel: 'admin', largura: 1280, altura: 720 }), p = a.pagina; await p.locator('.lado').waitFor();
  for (const c of [CIDADE, VIZINHA]) await a.admin('POST', '/mapa/baixar', { uf: 'RS', codigo: c }); await baixarTudo(a); await a.admin('POST', '/mapa/bairros', { taxa: 700, bairros: ['JARDIM TESTE'] }); await a.admin('POST', '/mapa/bairros', { cidade: 'Vizinha - RS', taxa: 1500, bairros: ['CENTRO'] });
  const c = await a.admin('POST', '/clientes', { nome: 'Pessoa Teste', telefone: '51977776666' }); await p.evaluate(() => { location.hash = 'clientes'; }); await p.getByRole('button', { name: /^Pessoa Teste/ }).click(); await p.getByRole('button', { name: /endereço/i }).first().click();
  const rua = p.getByLabel('Rua', { exact: true }), numero = p.getByLabel('Número', { exact: true }), bairro = lista(p, 'Bairro'), escolhido = (x) => p.waitForFunction((y) => [...document.querySelectorAll('dialog select')].some((s) => s.selectedOptions[0]?.text === y), x);
  await rua.fill('av 7 de setenbro'); await escolhido('Jardim Teste: R$ 7,00'); await a.ver('No mapa: Avenida Sete de Setembro, Jardim Teste'); await foto(a, 'rua-achou');
  await rua.fill('rua do centro'); await escolhido('Escolha o bairro'); await a.ver('Em qual bairro? Toque para preencher.'); await foto(a, 'rua-opcoes'); // não deixa o bairro da rua anterior
  await numero.fill('1010'); await escolhido('Centro, Vizinha: R$ 15,00'); await numero.fill('100'); await escolhido('Centro: R$ 5,00');
  await bairro.selectOption({ label: 'Vila Exemplo: R$ 10,00' }); await numero.fill('1010'); await a.ver('Pelo mapa, o bairro é este:'); await p.waitForTimeout(500); await escolhido('Vila Exemplo: R$ 10,00'); // o que a pessoa escolheu não muda sozinho
  await p.getByRole('button', { name: /^Centro, Vizinha/ }).click(); await escolhido('Centro, Vizinha: R$ 15,00');
  // Bairro que ainda não tem taxa: já abre o cadastro dele
  await rua.fill('Palmeiras'); await p.getByRole('button', { name: /^Jardim Teste, Vizinha.*ainda sem taxa/ }).click(); const novo = p.getByRole('group', { name: 'Bairro novo' }); assert.equal(await novo.getByLabel('Nome do bairro novo').inputValue(), 'Jardim Teste'); await foto(a, 'rua-sem-taxa');
  await novo.getByLabel('Taxa de entrega').fill('18'); await a.botao('Salvar bairro').click(); await escolhido('Jardim Teste, Vizinha: R$ 18,00'); assert.equal(await rua.inputValue(), 'Rua das Palmeiras');
  await p.setViewportSize({ width: 360, height: 640 }); await a.semRolar(); await foto(a, 'rua-celular'); await p.getByRole('dialog').getByRole('button', { name: /^Salvar|^Guardar|^Cadastrar/ }).last().click(); await p.getByRole('dialog').waitFor({ state: 'detached' });
  assert.equal((await a.admin('GET', '/clientes/' + c.id)).enderecos[0].bairro, 'Jardim Teste, Vizinha'); assert.deepEqual(a.erros, []);
});

test('escanear no navegador do Android: oferece o aplicativo antes da foto', async (t) => {
  const a = await iniciar(t); await a.pedido('Rua do Centro', '100');
  await a.pagina.addInitScript(() => { Object.defineProperty(window, 'isSecureContext', { value: false }); Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36' }); localStorage.setItem('convite-visto', '1'); }); await a.pagina.reload();
  await a.botao('Escanear comandas').click(); await a.botao('Tirar foto da comanda').waitFor(); await foto(a, 'escanear-android'); await a.semRolar();
  await a.pagina.getByRole('link', { name: 'Usar o aplicativo' }).click(); await a.pagina.waitForURL('**/baixar'); assert.deepEqual(a.erros, []);
});

test('escanear no iPhone: foto grande da comanda inteira, com outro código junto; pela internet, a câmera ao vivo', async (t) => {
  const a = await iniciar(t); const v = await a.pedido('Rua do Centro', '100');
  const iphone = (seguro) => a.pagina.addInitScript((s) => { Object.defineProperty(window, 'isSecureContext', { value: s }); Object.defineProperty(navigator, 'standalone', { value: true }); Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148' }); localStorage.setItem('convite-visto', '1'); }, seguro);
  await iphone(false); await a.pagina.reload(); await a.botao('Escanear comandas').click(); await a.ver('Por que foto?'); await a.ver(/o pedido abre já marcado, no Safari/); await foto(a, 'escanear-iphone'); await a.semRolar();
  // 12 megapixels, papel torto na mesa, meio desfocada, com o código do mapa maior que o do pedido
  const tirar = async (tamanho) => {
    const jpeg = await a.pagina.evaluate(async ([mapa, pedido, l]) => {
      const abrir = async (d) => { const i = new Image(); i.src = d; await i.decode(); return i; }, m = await abrir(mapa), p = await abrir(pedido);
      const q = document.createElement('canvas'); q.width = 3024; q.height = 4032; const x = q.getContext('2d'); x.fillStyle = '#7a6a58'; x.fillRect(0, 0, 3024, 4032); x.filter = 'blur(3px)'; x.translate(1500, 2000); x.rotate(0.12);
      x.fillStyle = '#eeeae0'; x.fillRect(-900, -1800, 1800, 3600); x.fillStyle = '#222'; for (let y = -1700; y < 200; y += 90) x.fillRect(-800, y, 600 + (y * 7919) % 700, 36);
      x.drawImage(m, -400, 300, 700, 700); x.drawImage(p, -l / 2, 1100, l, l); return q.toDataURL('image/jpeg', 0.7);
    }, [...(await Promise.all([papel('https://www.google.com/maps/dir/?api=1&destination=Rua+do+Centro+100+Centro'), papel('MC-PEDIDO:' + v.id)])).map((b) => 'data:image/png;base64,' + b.toString('base64')), tamanho]);
    await a.pagina.locator('input[type=file]').setInputFiles({ name: 'IMG_0001.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpeg.split(',')[1], 'base64') });
  };
  await tirar(500); await a.ver(`Pedido ${v.id} marcado. 1 no total.`); await a.botao('Tirar foto da próxima').waitFor();
  await a.botao('Fechar').click(); await a.botao('Escanear comandas').click(); await a.botao('Tirar foto da comanda').waitFor();
  await tirar(260); await a.ver(`Pedido ${v.id} marcado. 1 no total.`); await a.botao('Tirar foto da próxima').waitFor(); // código pequeno: só aparece olhando por pedaços
  // Restaurante com o uso pela internet ligado: oferece o endereço em que a câmera funciona
  a.servidor.banco.salvarConfig({ endereco_online: 'https://restaurante.exemplo.com' }); await a.pagina.reload(); await a.botao('Escanear comandas').click();
  assert.equal(await a.pagina.getByRole('link', { name: 'Abrir pela internet' }).getAttribute('href'), 'https://restaurante.exemplo.com'); await foto(a, 'escanear-iphone-internet'); await a.semRolar(); assert.deepEqual(a.erros, []);
});
