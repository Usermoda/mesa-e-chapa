// Licença: assinatura, módulos, conferência diária, sem internet e a tela
const test = require('node:test');
const assert = require('node:assert/strict');
const { generateKeyPairSync, sign } = require('node:crypto');
const { abrir } = require('./apoio');

// Um gerenciador de mentira: assina como o de verdade
function gerenciador() {
  const k = generateKeyPairSync('ed25519'), g = { responde: null, pedidos: [], dia: '2026-12-29' };
  g.servico = { endereco: 'https://licencas.exemplo', chave: k.publicKey.export({ format: 'jwk' }).x };
  g.assinar = (d) => { const c = 'GL1.' + Buffer.from(JSON.stringify({ v: 1, programa: 'MEC', codigo: 'MEC-7K2P-9XQD-4TRW', cliente: 'Lancheria Exemplo', loja: 'Centro', tipo: 'vitalicia', plano: 'Standard', vence: null, suspensa: false, mensalidade_ate: null, suporte_ate: '2027-01-28', modulos: [], emitida: new Date().toISOString(), ...d })).toString('base64url'); return `${c}.${sign(null, Buffer.from(c), k.privateKey).toString('base64url')}`; };
  g.buscar = async (url, o) => { const d = JSON.parse(o.body); g.pedidos.push({ url, d }); const r = g.responde(d); if (r instanceof Error) throw r; return { ok: !r.erro, json: async () => (r.erro ? r : { licenca: g.assinar({ pc: d.pc, ...r }) }) }; };
  g.sistema = { licenca: { servico: g.servico, buscar: g.buscar, hoje: () => g.dia } };
  return g;
}
const mods = (...m) => m.map((x) => (typeof x === 'string' ? { chave: x, ate: null } : x));

test('sem endereço configurado: tudo liberado e o assunto Licença não aparece', async () => {
  const a = await abrir({ movimento: false });
  try {
    assert.equal((await a.admin('GET', '/ajustes')).tem_licenca, false); assert.equal((await a.admin('GET', '/inicio')).licenca.lembrete, '');
    await assert.rejects(a.admin('POST', '/licenca', { codigo: 'MEC-1' }), /ainda não está ligado/);
    await assert.rejects(a.admin('POST', '/licenca/teste', { ligacao: 'GLT1.xx' }), /Não permitido/);
    for (const m of ['ifood', 'cardapio', 'motoboy']) assert.ok(a.servidor.licenca.temModulo(m));
  } finally { await a.fechar(); }
});

test('regras: ativar, módulos, mensalidade, suspensa, troca e licença falsa', async () => {
  const g = gerenciador(), a = await abrir({ movimento: false, sistema: g.sistema }), L = a.servidor.licenca;
  try {
    // Sem licença: funciona tudo, só com o lembrete, e só para o Admin
    assert.match((await a.admin('GET', '/inicio')).licenca.lembrete, /ainda não tem licença/); assert.ok(L.temModulo('ifood'));
    assert.equal((await (await fetch(a.url + '/api/inicio')).json()).licenca.lembrete, '');
    g.responde = () => ({ erro: 'Não achei esse código.', motivo: 'codigo' }); await assert.rejects(a.admin('POST', '/licenca', { codigo: 'mec-errado' }), /Não achei/);
    // Ativa. O código pode vir com espaço e em minúsculas
    g.responde = () => ({ modulos: mods('fidelidade', { chave: 'ifood', ate: '2027-01-10' }), mensalidade_ate: '2026-12-31' });
    const v = await a.admin('POST', '/licenca', { codigo: ' mec-7k2p-9xqd-4trw ' }), pedido = g.pedidos.at(-1);
    assert.equal(pedido.url, 'https://licencas.exemplo/v1/ativar'); assert.equal(pedido.d.codigo, 'MEC-7K2P-9XQD-4TRW'); assert.match(pedido.d.pc, /^PC(-[0-9A-F]{4}){3}$/); assert.equal(v.pc, pedido.d.pc);
    assert.deepEqual(Object.keys(pedido.d).sort(), ['codigo', 'loja', 'pc', 'programa', 'versao']); // nada de cliente nem venda sai daqui
    assert.ok(L.temModulo('fidelidade') && L.temModulo('ifood') && L.temModulo('caixa')); assert.ok(!L.temModulo('motoboy') && !L.temModulo('cardapio'));
    assert.ok(!JSON.stringify(await a.admin('GET', '/ajustes')).includes('GL1.'));
    // O que não está na licença não liga; o caixa continua
    await assert.rejects(a.admin('POST', '/usuarios', { nome: 'Moto', papel: 'motoboy' }), /motoboy: não faz parte/);
    await assert.rejects(a.admin('POST', '/ajustes', { online_ligado: '1' }), /Cardápio online: não faz parte/);
    await a.admin('POST', '/ajustes', { tipo_loja: 'matriz' }); await assert.rejects(a.admin('POST', '/lojas', { nome: 'Praia' }), /Matriz e filiais: não faz parte/);
    await a.admin('POST', '/caixa/abrir', { valor: 1000 });
    // Mensalidade vencida: avisa e, depois da tolerância, para só o iFood
    g.dia = '2027-01-05'; assert.match(L.lembrete(), /venceu em 31\/12\/2026/); assert.ok(L.temModulo('ifood'));
    g.dia = '2027-01-11'; assert.match(L.lembrete(), /Parado.*iFood/); assert.ok(!L.temModulo('ifood') && L.temModulo('fidelidade'));
    // Sem internet segue com a que tem; conferindo, recebe o que mudou
    g.responde = () => new Error('sem rede'); await L.rotina(); assert.ok(L.temModulo('fidelidade'));
    g.responde = () => ({ modulos: mods('fidelidade', 'cardapio', 'motoboy'), suspensa: true }); await a.admin('POST', '/licenca/conferir', {});
    assert.match(L.lembrete(), /suspensa/); assert.ok(L.temModulo('cardapio')); await a.admin('POST', '/usuarios', { nome: 'Moto', papel: 'motoboy' });
    // Falsa, de outro computador e arquivo antigo
    const outro = gerenciador(), pc = pedido.d.pc;
    await assert.rejects(a.admin('POST', '/licenca', { codigo: outro.assinar({ pc }) }), /não é válida/);
    const [x, , z] = g.assinar({ pc }).split('.'); await assert.rejects(a.admin('POST', '/licenca', { codigo: [x, Buffer.from(JSON.stringify({ programa: 'MEC', pc, modulos: [] })).toString('base64url'), z].join('.') }), /não é válida/);
    await assert.rejects(a.admin('POST', '/licenca', { codigo: g.assinar({ pc: 'PC-AAAA-BBBB' }) }), /outro computador/);
    await assert.rejects(a.admin('POST', '/licenca', { codigo: g.assinar({ pc, emitida: '2020-01-01T00:00:00Z' }) }), /mais antigo/);
    await assert.rejects(a.admin('POST', '/licenca', { codigo: g.assinar({ pc, programa: 'ACA' }) }), /não é válida/);
    await a.admin('POST', '/licenca', { codigo: g.assinar({ pc, modulos: mods('loja') }) }); assert.ok(L.temModulo('loja'));
    // Um erro qualquer não tira a licença. A troca de computador tira, e volta a ficar tudo liberado
    g.responde = () => ({ erro: 'Muitas tentativas.', motivo: 'freio' }); await assert.rejects(L.conferir()); assert.ok(!L.temModulo('ifood'));
    g.responde = () => ({ erro: 'Este computador não está mais nesta licença.', motivo: 'trocado' }); await assert.rejects(L.conferir()); assert.ok(L.temModulo('ifood')); assert.match(L.ver().problema, /não está mais/);
    assert.equal(g.pedidos.at(-1).url, 'https://licencas.exemplo/v1/conferir');
  } finally { await a.fechar(); }
});

test('tela: ligar ao gerenciador de teste, ativar e ver os módulos, no celular', async () => {
  const g = gerenciador(), a = await abrir({ movimento: false, largura: 390, altura: 780, sistema: { licenca: { teste: true, buscar: g.buscar, hoje: () => g.dia } } }), p = a.pagina; p.setDefaultTimeout(8000);
  const foto = async (n) => { assert.equal(await p.evaluate(() => [...document.querySelectorAll('.tela-meio, .cartao, .janela-meio')].filter((e) => e.scrollWidth > e.clientWidth + 1).length), 0, n); if (process.env.FOTOS) { await p.waitForTimeout(200); await p.screenshot({ path: `${process.env.FOTOS}/licenca-${n}.png` }); } };
  try {
    await p.locator('.casca').waitFor(); await p.evaluate(() => { location.hash = 'ajustes/licenca'; });
    await p.getByLabel('Ligação do gerenciador').fill('qualquer coisa'); await p.getByRole('button', { name: 'Ligar', exact: true }).click(); await p.getByText('Esta ligação não serve').waitFor(); await foto('1-ligar');
    await p.getByLabel('Ligação do gerenciador').fill('GLT1.' + Buffer.from(JSON.stringify(['https://licencas.exemplo', g.servico.chave])).toString('base64url')); await p.getByRole('button', { name: 'Ligar', exact: true }).click();
    await p.getByText('Este computador ainda não tem licença').waitFor(); await foto('2-ativar');
    g.responde = () => ({ erro: 'Não achei esse código.', motivo: 'codigo' }); await p.getByLabel('Código da licença').fill('MEC-1'); await p.getByRole('button', { name: 'Ativar', exact: true }).click(); await p.getByText('Não achei esse código').waitFor();
    await p.getByRole('button', { name: 'Estou sem internet' }).click(); await p.locator('dialog').getByText(a.servidor.licenca.ver().pc).waitFor(); await foto('3-sem-internet');
    await p.locator('dialog input[type=file]').setInputFiles({ name: 'licenca.lic', mimeType: 'text/plain', buffer: Buffer.from(g.assinar({ pc: a.servidor.licenca.ver().pc, modulos: mods('motoboy') })) });
    await p.waitForFunction(() => [...document.querySelectorAll('dialog input')].some((i) => i.value.startsWith('GL1.'))); await p.locator('dialog').getByRole('button', { name: 'Ativar' }).click();
    await p.getByText('O que está incluído').waitFor(); assert.equal(await p.getByText('Cardápio online: não incluído').count(), 1); await foto('4-ativa');
    g.responde = () => ({ modulos: mods('motoboy', 'cardapio') }); await p.getByRole('button', { name: 'Conferir agora' }).click(); await p.getByText('Conferida em').waitFor(); assert.equal(await p.getByText('Cardápio online: não incluído').count(), 0);
    assert.deepEqual(a.erros, []);
  } finally { await a.fechar(); }
});
