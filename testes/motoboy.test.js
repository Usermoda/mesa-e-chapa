// Motoboy: mapa, rota, entrega na rua sem Wi-Fi e acerto no caixa
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { abrir, SENHAS } = require('./apoio');
const { ibgeFalso, CIDADE } = require('./ibge-falso');
const { criarMapa, ordenarRota, nomeDeRua } = require('../servidor/mapa');
const { criarServidor } = require('../servidor/servidor');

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
  assert.deepEqual((await m.cidades('RS')).map((c) => c.nome), ['Cidade de Teste', "Santa Barbara D'oeste", 'Santo Ângelo']);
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
  await a.botao('Entreguei').click(); await a.ver(/^Recebeu R\$/); await foto(a, 'motoboy-receber'); await a.botao('Dinheiro').click();
  await a.ver('1 entrega guardada no celular'); await agora.getByText('Flores da Cunha').waitFor();
  await a.botao('Cheguei').click(); await a.botao('Entreguei').click(); await a.botao('Sim, entreguei').click();
  await a.botao('Não deu').click(); await a.botao('Ninguém atendeu').click(); await a.ver('3 entregas guardadas'); await a.semRolar(); await foto(a, 'motoboy-sem-rede');
  assert.equal((await no(a, meio.id)).entrega_status, 'rua');
  // Terminadas as entregas, só sobra no celular o que falta mandar, sem dados do cliente
  assert.doesNotMatch(await a.pagina.evaluate((id) => localStorage.getItem('motoboy-rota-' + id), 4), /Flores|Cliente \d|519/);

  // Voltou ao Wi-Fi: tudo vai sozinho
  await a.pagina.unroute('**/api/**'); await a.pagina.evaluate(() => window.dispatchEvent(new Event('online')));
  await a.ver('Acerte no caixa'); await foto(a, 'motoboy-acerto');
  assert.equal((await no(a, meio.id)).status, 'paga');
  let v = await no(a, perto.id); assert.equal(v.entrega_status, 'rua'); assert.equal(v.motoboy.resultado, 'entregue'); assert.equal(v.motoboy.forma, 'Dinheiro'); assert.ok(v.motoboy.saiu_em <= v.motoboy.chegou_em && v.motoboy.chegou_em <= v.motoboy.resultado_em);
  v = await no(a, longe.id); assert.equal(v.motoboy.resultado, 'voltou'); await a.ver('Voltou: Ninguém atendeu');
  // O caixa recebe o dinheiro dele e fecha o pedido
  await a.admin('POST', `/vendas/${perto.id}/pagar`, { chave: chave(), forma_id: 1, recebido: perto.falta }); await a.admin('POST', `/entregas/${perto.id}`, { para: 'entregue' });
  await a.pagina.getByText('Acerte no caixa').waitFor({ state: 'detached' });
  // O que voltou pode sair de novo
  await a.pagina.getByRole('checkbox', { name: 'Pedido ' + longe.id }).click(); await a.botao('Sair com 1 pedido').click(); await a.ver('Sua rota: falta 1 entrega');
  assert.equal((await no(a, longe.id)).motoboy.resultado, ''); assert.equal((await no(a, longe.id)).motoboy.chegou_em, null);
  assert.deepEqual(a.erros, []);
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
  for (const f of ['/', '/base.css', '/app.js', '/base.js', '/lib/preact.js', '/paginas/motoboy.js', '/paginas/motoboy-guardado.js']) assert.ok(lista.includes(f), f);
  assert.ok(!lista.some((x) => x.startsWith('/api'))); await foto(a, 'motoboy-aplicativo');
  await a.botao('Cheguei').click(); await a.botao('Entreguei').click(); await a.botao('Pix').click(); await a.ver('Acerte no caixa');
  await a.pagina.waitForFunction(() => window.pedidosAoApp.includes('soltar')); assert.equal((await no(a, v.id)).motoboy.forma, 'Pix');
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
  assert.equal((await m1('POST', '/motoboy/' + v.id, { resultado: 'entregue' })).s, 400); // falta dizer como pagou
  for (let i = 0; i < 2; i++) assert.deepEqual((await m1('POST', '/motoboy/' + v.id, { resultado: 'entregue', forma_id: 1, em: '1999-01-01 00:00:00' })).j, {}); // repetido não muda nada
  assert.notEqual((await no(a, v.id)).motoboy.resultado_em, '1999-01-01 00:00:00');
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
  await a.botao('Entreguei').click(); await a.botao('Dinheiro').click(); await a.ver('Sua rota: falta 1 entrega'); await a.pagina.waitForTimeout(500);
  assert.equal((await no(a, perto.id)).motoboy.resultado, 'entregue'); assert.equal((await no(a, longe.id)).motoboy.nome, 'Motoboy'); assert.deepEqual(a.erros, []);
});

test('sem conexão: se outro motoboy já levou, o aviso fica na tela até ele ler', async (t) => {
  const a = await iniciar(t), v = await a.pedido('Rua do Centro', '100'); await a.pagina.getByRole('checkbox').waitFor(); await a.pagina.waitForTimeout(300);
  await a.pagina.route('**/api/**', (r) => r.abort()); await a.pagina.getByRole('checkbox').click(); await a.botao('Sair com 1 pedido').click(); await a.ver('Sua rota: falta 1 entrega');
  await a.botao('Cheguei').click(); await a.botao('Entreguei').click(); await a.botao('Dinheiro').click(); await a.ver('1 entrega guardada');
  const b = a.servidor.banco; b.executar("INSERT INTO funcionarios (nome, papel, pin_hash) VALUES ('Outro', 'motoboy', 'z')"); b.executar("INSERT INTO entregas_motoboy (venda_id, funcionario_id, saiu_em) VALUES (?, 5, '2026-12-28 20:00:00')", v.id); b.executar("UPDATE vendas SET entrega_status = 'rua' WHERE id = ?", v.id);
  await a.pagina.unroute('**/api/**'); await a.pagina.evaluate(() => window.dispatchEvent(new Event('online')));
  await a.ver(/já saiu com Outro.*entregou e recebeu em Dinheiro.*Fale com o caixa/); await foto(a, 'motoboy-aviso'); assert.equal((await no(a, v.id)).motoboy.nome, 'Outro');
  await a.pagina.reload(); await a.ver(/já saiu com Outro/); await a.botao('Entendi').click(); await a.pagina.getByText(/já saiu com Outro/).waitFor({ state: 'detached' });
  assert.deepEqual(a.erros, []);
});
