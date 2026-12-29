// Liga um servidor de teste já configurado, com dados inventados, e abre o navegador nele.
// Uso:  const a = await require('./apoio').abrir({ papel: 'admin', largura: 1280, altura: 800 });
//       await a.pagina.screenshot({ path: '...' });  await a.fechar();
const { chromium } = require('playwright-core');
const fs = require('node:fs');
const { criarServidor } = require('../servidor/servidor');
const { ibgeFalso, CIDADE } = require('./ibge-falso');
const SENHAS = { admin: 'panela azul 11', atendente: 'panela azul 22', garcom: 'panela azul 33', motoboy: 'panela azul 44' }; // senhas só deste teste
const USUARIOS = { admin: 'admin', atendente: 'vendedor', garcom: 'garcom', motoboy: 'motoboy' };
async function abrir({ papel = 'admin', largura = 1280, altura = 800, instalar = true, movimento = true, sistema = {} } = {}) {
  const s = criarServidor({ arquivoBanco: ':memory:', porta: 0, sistema: { impressoras: async () => ['Térmica Caixa', 'Térmica Cozinha'], mapa: { buscar: ibgeFalso() }, ...sistema } });
  s.impressao.definirImpressora(async () => {});
  const url = `http://localhost:${await s.ouvir()}`;
  const cliente = async () => { let cookie = ''; return async (metodo, rota, corpo) => {
    const r = await fetch(url + '/api' + rota, { method: metodo, headers: { ...(metodo === 'POST' ? { 'Content-Type': 'application/json' } : {}), cookie }, body: metodo === 'POST' ? JSON.stringify(corpo || {}) : undefined });
    const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; const j = await r.json(); if (!r.ok) throw new Error(`${metodo} ${rota}: ${j.erro}`); return j; }; };
  const admin = await cliente();
  if (instalar) {
    const { provisorias } = await admin('POST', '/instalar', { nome_restaurante: 'Lancheria Exemplo', qtd_mesas: 12, origem_rua: 'Rua do Centro', origem_numero: '10', senha: SENHAS.admin, impressora_caixa: 'Térmica Caixa', impressora_cozinha: 'Térmica Cozinha', exemplo: true });
    for (const [i, p] of provisorias.entries()) { const x = await cliente(); await x('POST', '/entrar', { usuario: p.usuario, senha: p.senha }); await x('POST', '/minha-senha', { senha: i ? SENHAS.garcom : SENHAS.atendente }); }
    if (papel === 'motoboy') { // é o usuário 4, com o mapa da cidade inventada já baixado
      const p = await admin('POST', '/usuarios', { nome: 'Motoboy', papel }), x = await cliente(); await x('POST', '/entrar', { usuario: p.usuario, senha: p.senha }); await x('POST', '/minha-senha', { senha: SENHAS.motoboy });
      await admin('POST', '/mapa/baixar', { uf: 'RS', codigo: CIDADE }); while (!(await admin('GET', '/mapa')).mapa) await new Promise((ok) => setTimeout(ok, 20)); await admin('POST', '/ajustes', { origem_rua: 'Rua do Centro', origem_numero: '10', origem_bairro: 'Centro' });
    }
    if (movimento) { // restaurante em funcionamento
      const pr = (await admin('GET', '/cardapio')).produtos, id = (n) => pr.find((p) => p.nome === n).id; let k = 0; const chave = () => `apoio-${String(++k).padStart(5, '0')}`;
      await admin('POST', '/caixa/abrir', { valor: 20000 });
      await admin('POST', `/cadastro/produtos/${id('Refrigerante lata')}`, { controla_estoque: true, estoque_minimo: 12 }); await admin('POST', `/estoque/${id('Refrigerante lata')}`, { chave: chave(), tipo: 'entrada', qtd: 13, motivo: 'Compra' });
      await admin('POST', '/mesas/4/pedido', { chave: chave(), itens: [{ produto_id: id('X-Burger'), qtd: 2 }, { produto_id: id('Refrigerante lata'), qtd: 2 }] });
      await admin('POST', '/mesas/7/pedido', { chave: chave(), itens: [{ produto_id: id('À la minuta'), qtd: 1 }] }); await admin('POST', '/mesas/7/conta', {});
      const b = (await admin('GET', '/bairros'))[0]; const c = await admin('POST', '/clientes', { nome: 'Cliente Exemplo', telefone: '51900000000', endereco: { rua: 'Rua de Exemplo', numero: '100', bairro_id: b.id, referencia: 'Casa azul' } });
      const forma = (await admin('GET', '/cardapio')).formas; await admin('POST', '/vendas', { chave: chave(), tipo: 'entrega', cliente_id: c.id, endereco_id: c.enderecos[0].id, forma_id: forma[0].id, troco_para: 10000, itens: [{ produto_id: id('X-Bacon'), qtd: 1 }] });
      const v = await admin('POST', '/vendas', { chave: chave(), tipo: 'balcao', itens: [{ produto_id: id('Pudim'), qtd: 2 }] }); await admin('POST', `/vendas/${v.id}/pagar`, { chave: chave(), forma_id: forma[1].id, recebido: v.falta });
    }
  }
  const executavel = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium'].find((x) => fs.existsSync(x));
  const navegador = await chromium.launch({ executablePath: executavel, args: ['--no-sandbox'] });
  const contexto = await navegador.newContext({ viewport: { width: largura, height: altura }, locale: 'pt-BR' }); const pagina = await contexto.newPage(); const erros = [];
  pagina.on('pageerror', (e) => erros.push(e.message)); pagina.on('console', (m) => m.type() === 'error' && !/401|403|Failed to load resource/.test(m.text()) && erros.push(m.text()));
  if (instalar && papel) { const r = await contexto.request.post(url + '/api/entrar', { data: { usuario: USUARIOS[papel], senha: SENHAS[papel] } }); if (!r.ok()) throw new Error(await r.text()); }
  await pagina.goto(url);
  return { url, pagina, admin, erros, servidor: s, fechar: async () => { await navegador.close(); await s.fechar(); } };
}
module.exports = { abrir, SENHAS, USUARIOS };
