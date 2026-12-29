// Telefone, CPF e CNPJ com formato certo: a regra, o servidor e os campos da tela
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../telas/formatos.js');
const { abrir } = require('./apoio');

// Digita uma tecla de cada vez, no fim do campo
const digitar = (tipo, texto) => [...texto].reduce((v, c) => F.digitar(tipo, v + c, v).texto, '');

test('formato: digitando, colando e sem deixar passar do tamanho', () => {
  for (const [texto, certo] of [['51900000000999', '(51) 90000-0000'], ['5133334444999', '(51) 3333-4444'], ['+5551900000000', '(51) 90000-0000'], ['051900000000', '(51) 90000-0000'], ['559999900001', '(55) 99999-0000'], ['5190', '(51) 90']]) assert.equal(digitar('telefone', texto), certo, texto);
  for (const colado of ['+55 (51) 90000-0000', '5551900000000', '51 90000 0000', '051 90000-0000']) assert.equal(F.digitar('telefone', colado).texto, '(51) 90000-0000', colado);
  // No meio do número: põe o 9 que faltava, apaga um número, e o campo cheio não aceita mais um
  assert.deepEqual(F.digitar('telefone', '(51) 93333-4444', '(51) 3333-4444', 6), { texto: '(51) 93333-4444', cursor: 6 });
  assert.deepEqual(F.digitar('telefone', '(51) 912345-6789', '(51) 91234-6789', 12), { texto: '(51) 91234-6789', cursor: 10 });
  assert.equal(digitar('cpf', '529982247259'), '529.982.247-25'); assert.equal(digitar('cnpj', '12abc34501de35x9'), '12.ABC.345/01DE-35');
});

test('formato: diz o que está errado', () => {
  const p = (tipo, t, certo) => assert.equal(F.problema(tipo, t), certo, t);
  for (const t of ['', '(51) 90000-0000', '51 3333-4444', '+55 51 90000 0000']) p('telefone', t, '');
  p('telefone', '(51) 90000-000', 'Falta 1 número no telefone'); p('telefone', '(51) 3333', 'Faltam 4 números no telefone'); p('telefone', '(20) 90000-0000', 'Este DDD não existe');
  p('telefone', '(51) 8454-0000', 'O celular começa com 9, depois do DDD'); p('telefone', '519000000001', 'O telefone tem números a mais');
  p('cpf', '529.982.247-25', ''); p('cpf', '529.982.247-24', 'CPF inválido'); p('cpf', '111.111.111-11', 'CPF inválido');
  p('cnpj', '12.ABC.345/01DE-35', ''); p('cnpj', '11.222.333/0001-81', ''); p('cnpj', '11.222.333/0001-82', 'CNPJ inválido'); p('cnpj', '11.222', 'Faltam 9 números no CNPJ');
});

test('formato no servidor: recusa errado, aceita cadastro antigo e não duplica', async () => {
  const a = await abrir({ papel: 'atendente' }), banco = a.servidor.banco, erro = async (corpo, texto, rota = '/clientes') => assert.rejects(a.admin('POST', rota, corpo), texto);
  await erro({ nome: 'Pessoa', telefone: '51 8454-0000' }, /começa com 9/); await erro({ nome: 'Pessoa', telefone: '5190000000' }, /Falta 1 número/); await erro({ nome: 'Pessoa', telefone: '' }, /Falta o telefone/);
  // Gravados antes desta versão: com 55, sem o 9 e com número a menos
  const por = (nome, tel) => banco.executar("INSERT INTO clientes (nome, telefone, criado_em) VALUES (?,?,'2026-01-01 10:00:00')", nome, tel).id;
  const com55 = por('Antigo Com 55', '5551977776666'), sem9 = por('Antigo Sem 9', '5184441111'), ruim = por('Antigo Curto', '5181234567');
  for (const [t, id] of [['51977776666', com55], ['(51) 98444-1111', sem9]]) { await erro({ nome: 'Repetido', telefone: t }, /já tem cadastro/); assert.equal((await a.admin('GET', '/clientes?telefone=1&q=' + encodeURIComponent(t))).id, id); assert.equal((await a.admin('GET', '/clientes?q=' + encodeURIComponent(t)))[0].id, id); }
  // Muda só o nome: o telefone antigo não trava. Mudar o telefone passa pela regra
  assert.equal((await a.admin('POST', '/clientes/' + ruim, { nome: 'Nome Novo', telefone: '5181234567' })).telefone, '5181234567');
  assert.equal((await a.admin('POST', '/clientes/' + com55, { nome: 'Nome Novo', telefone: '51977776666' })).telefone, '5551977776666');
  await erro({ nome: 'X', telefone: '51 98444-1111' }, /outro cliente/, '/clientes/' + ruim); await erro({ nome: 'X', telefone: '51 9444-1111' }, /Falta 1/, '/clientes/' + ruim);
  assert.equal((await a.admin('POST', '/clientes/' + sem9, { nome: 'Antigo', telefone: '51984441111' })).telefone, '51984441111');
  await erro({ cnpj: '11.222.333/0001-82' }, /CNPJ inválido/, '/ajustes'); await a.admin('POST', '/ajustes', { cnpj: '11222333000181', online_whatsapp: '+55 51 3333-4444' });
  assert.equal(banco.config().cnpj, '11.222.333/0001-81'); assert.equal(banco.config().online_whatsapp, '5133334444'); await a.admin('POST', '/ajustes', { cnpj: '', online_whatsapp: '' });
  await a.fechar();
});

test('formato na tela: o campo formata, para no tamanho certo e avisa', async () => {
  const a = await abrir({ papel: 'admin', largura: 1366, altura: 700 }), p = a.pagina, campo = p.getByLabel('Telefone com DDD');
  const antigo = a.servidor.banco.executar("INSERT INTO clientes (nome, telefone, criado_em) VALUES ('Cadastro Antigo','5184541111','2026-01-01 10:00:00')").id;
  await p.evaluate(() => { location.hash = 'clientes'; }); await p.getByRole('button', { name: 'Adicionar cliente' }).click(); await p.getByLabel('Nome do cliente').fill('Pessoa Formato');
  await campo.click(); await p.keyboard.type('5198454'); assert.equal(await campo.inputValue(), '(51) 98454'); await p.getByRole('button', { name: 'Faltam 4 números no telefone' }).waitFor();
  assert.equal(await p.locator('.campo-erro').count(), 0); await p.keyboard.press('Tab'); await p.locator('.campo-erro').waitFor(); // só avisa depois de sair do campo
  if (process.env.CAPTURAS) await p.screenshot({ path: process.env.CAPTURAS + '/formato-telefone.png' });
  await campo.click(); await p.keyboard.press('End'); await p.keyboard.type('0000777'); assert.equal(await campo.inputValue(), '(51) 98454-0000');
  // Corrige um número no meio sem o cursor pular para o fim
  for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowLeft'); await p.keyboard.press('Backspace'); await p.keyboard.type('3'); assert.equal(await campo.inputValue(), '(51) 98453-0000');
  await p.getByRole('button', { name: 'Salvar cliente' }).click(); await p.getByText('Cliente salvo.').waitFor();
  // Cadastro antigo: muda o nome sem mexer no telefone
  await p.getByRole('button', { name: /^Cadastro Antigo/ }).click(); await p.getByLabel('Nome', { exact: true }).fill('Nome Corrigido'); assert.equal(await campo.inputValue(), '(51) 8454-1111');
  await p.getByRole('button', { name: 'Salvar', exact: true }).click(); await p.getByText('Cadastro salvo.').waitFor(); assert.equal((await a.admin('GET', '/clientes/' + antigo)).nome, 'Nome Corrigido');
  // Põe o 9 que faltava, no lugar certo
  await campo.click(); await p.keyboard.press('Home'); for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowRight'); await p.keyboard.type('9'); assert.equal(await campo.inputValue(), '(51) 98454-1111');
  await a.fechar();
});
