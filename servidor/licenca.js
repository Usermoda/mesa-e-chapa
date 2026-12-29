// =====================================================================
// LICENÇA: o que este restaurante comprou
//
//   1. o Admin cola o código da compra em Ajustes > Licença;
//   2. o servidor de licenças responde com um texto assinado, com a lista de módulos;
//   3. o programa confere a assinatura aqui mesmo, sem internet, e guarda o texto;
//   4. uma vez por dia pergunta se algo mudou. Sem resposta, segue com a que tem.
//
// REGRAS (não mudar sem combinar):
//   - o caixa, as mesas e a cozinha NUNCA param por causa da licença;
//   - sem licença fica tudo liberado, só com um lembrete para o Admin;
//   - com licença, só param os módulos que não estão nela;
//   - suspensa ou teste acabado: só avisa o Admin;
//   - pedido que já entrou sempre vai até o fim.
//
// O endereço do servidor e a chave pública ficam em servidor/licencas.json. Vazio = controle desligado.
// A chave pública só confere: com ela ninguém consegue criar uma licença. A que assina não fica aqui.
// =====================================================================
const { createHash, createPublicKey, verify } = require('node:crypto');
const { agora } = require('./banco');
const { Aviso, exigir, texto } = require('./util');

const SIGLA = 'MEC'; // o Mesa e Chapa no gerenciador
// Os módulos vendidos separados. O que não está aqui faz parte do Standard e nunca é conferido
const MODULOS = { motoboy: 'Aplicativo do motoboy', cardapio: 'Cardápio online', fidelidade: 'Fidelidade e cupons', loja: 'Matriz e filiais', ifood: 'iFood', '99food': '99Food', ze_delivery: 'Zé Delivery', uber: 'Uber Direct', nota_fiscal: 'Nota fiscal' };
const dataBr = (d) => d.split('-').reverse().join('/');

// Confere a assinatura e devolve os dados, ou null se o texto não veio do gerenciador
function abrir(licenca, chavePublica) {
  try {
    const [versao, dados, assinatura, sobra] = licenca.split('.');
    const chave = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: chavePublica }, format: 'jwk' });
    if (versao !== 'GL1' || sobra !== undefined || !verify(null, Buffer.from(`${versao}.${dados}`), chave, Buffer.from(assinatura, 'base64url'))) return null;
    const d = JSON.parse(Buffer.from(dados, 'base64url'));
    return d.programa === SIGLA && Array.isArray(d.modulos) ? d : null;
  } catch { return null; }
}

function criarLicenca({ banco, versao = '', servico: fixo = require('./licencas.json'), teste = false, avisar = () => {}, buscar = fetch, hoje = () => agora().slice(0, 10) }) {
  // teste = true só no teste online (build/teste-online.js): lá o servidor de licenças é escolhido na tela.
  // No programa vendido isso não existe, senão qualquer um apontaria para um servidor próprio.
  const servico = () => { if (teste) try { return JSON.parse(banco.config().licenca_servico); } catch { /* ainda não escolheu */ } return fixo; };
  const ligado = () => { const s = servico(); return !!(s.endereco && s.chave); };
  // O número do computador principal. Sai do loja_id, que mora no banco: quem restaura a cópia num
  // computador novo continua com a mesma licença, sem pedir a troca.
  const pc = () => { const h = createHash('sha256').update('licenca:' + banco.config().loja_id).digest('hex').toUpperCase(); return `PC-${h.slice(0, 4)}-${h.slice(4, 8)}-${h.slice(8, 12)}`; };

  // A licença guardada. Conferir a assinatura custa um pouco, então só refazemos quando o texto muda
  let lida = { texto: null, dados: null };
  function atual() {
    if (!ligado()) return null;
    const t = banco.um("SELECT valor FROM config WHERE chave = 'licenca'")?.valor || '';
    if (t !== lida.texto) { const d = t ? abrir(t, servico().chave) : null; lida = { texto: t, dados: d?.pc === pc() ? d : null }; }
    return lida.dados;
  }
  const vale = (m) => !!m && (!m.ate || m.ate >= hoje());

  // Este restaurante tem o módulo? Sem licença, sim: quem já usava o programa não perde nada
  function temModulo(nome) { const l = atual(); return !l || !Object.hasOwn(MODULOS, nome) || vale(l.modulos.find((m) => m.chave === nome)); }
  const exigirModulo = (nome) => exigir(temModulo(nome), `${MODULOS[nome]}: não faz parte da sua licença. Fale com quem vendeu o programa.`, 403);

  // O aviso para o Admin. Vazio = está tudo certo
  function lembrete() {
    if (!ligado()) return '';
    const l = atual();
    if (!l) return 'Este computador ainda não tem licença. O programa funciona normalmente.';
    if (l.suspensa) return 'A licença está suspensa. O programa continua funcionando. Fale com quem vendeu.';
    if (l.vence && l.vence < hoje()) return `O teste acabou em ${dataBr(l.vence)}. O programa continua funcionando. Fale com quem vendeu.`;
    const parados = l.modulos.filter((m) => !vale(m)).map((m) => MODULOS[m.chave] || m.chave);
    if (parados.length) return `Parado por falta da mensalidade: ${parados.join(', ')}. O resto continua funcionando.`;
    if (l.mensalidade_ate && l.mensalidade_ate < hoje()) return `A mensalidade venceu em ${dataBr(l.mensalidade_ate)}. Fale com quem vendeu o programa.`;
    return '';
  }
  // Uma linha, para a tela Sobre. Qualquer pessoa vê, então não leva nome nem código
  function resumo() {
    const l = atual(); if (!l) return ligado() ? 'Ainda sem licença. Uso liberado.' : 'Uso liberado, sem bloqueio por licença.';
    return l.tipo === 'teste' ? `Teste até ${dataBr(l.vence)}.` : 'Vitalícia.';
  }
  // Tudo, para Ajustes > Licença (só o Admin)
  function ver() {
    const l = atual(), c = banco.config();
    return { ligado: ligado(), teste, servidor: teste ? servico().endereco : '', pc: ligado() ? pc() : '', lembrete: lembrete(), conferida_em: c.licenca_em || '', problema: c.licenca_problema || '',
      licenca: l && { codigo: l.codigo, cliente: l.cliente, loja: l.loja, tipo: l.tipo, plano: l.plano, vence: l.vence, suspensa: l.suspensa, mensalidade_ate: l.mensalidade_ate, suporte_ate: l.suporte_ate || null,
        modulos: Object.entries(MODULOS).map(([chave, nome]) => { const m = l.modulos.find((x) => x.chave === chave); return { chave, nome, tem: vale(m), parou: !!m && !vale(m), ate: m?.ate || null }; }).filter((m) => m.tem || m.parou || !['ze_delivery', 'uber', 'nota_fiscal'].includes(m.chave)) } };
  }

  // Guarda uma licença nova, depois de conferir se é verdadeira e deste computador
  function guardar(t, conferida) {
    const d = abrir(t, servico().chave);
    exigir(d, 'Esta licença não é válida. Peça outra a quem vendeu o programa.');
    exigir(d.pc === pc(), `Esta licença é de outro computador (${String(d.pc).slice(0, 25)}). O número deste é ${pc()}.`);
    const antiga = atual(); // um arquivo velho não pode trazer de volta o que já mudou
    exigir(!antiga || antiga.codigo !== d.codigo || d.emitida >= antiga.emitida, 'Este arquivo é mais antigo que a licença em uso. Peça um novo.');
    banco.salvarConfig({ licenca: t, licenca_problema: '', ...(conferida ? { licenca_em: agora() } : {}) });
    avisar('inicio');
  }
  async function perguntar(acao, codigo) {
    const c = banco.config();
    let r, j;
    try {
      r = await buscar(`${servico().endereco.replace(/\/+$/, '')}/v1/${acao}`, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15_000), headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ codigo, programa: SIGLA, pc: pc(), loja: (c.nome_loja || c.nome_restaurante).slice(0, 60), versao: versao.slice(0, 20) }) });
      j = await r.json();
    } catch { throw new Aviso('Não consegui falar com o servidor de licenças. Confira a internet e tente de novo.', 502); }
    if (!r.ok) throw Object.assign(new Aviso(texto(j?.erro, 'Resposta', 300, false) || 'O servidor de licenças respondeu com erro.', 502), { motivo: j?.motivo });
    exigir(typeof j?.licenca === 'string' && j.licenca.length < 20_000, 'O servidor de licenças respondeu errado. Tente mais tarde.', 502);
    return j.licenca;
  }

  // Só no teste: cola a ligação copiada do gerenciador de teste, com o endereço e a chave pública dele
  function ligarTeste(t) {
    exigir(teste, 'Não permitido.', 403);
    let s; try { const [endereco, chave] = JSON.parse(Buffer.from(/^GLT1\.([\w-]+)$/.exec(String(t).trim())[1], 'base64url')); s = { endereco: new URL(endereco), chave }; } catch { throw new Aviso('Esta ligação não serve. Copie de novo, em Ajustes, no gerenciador de teste.'); }
    exigir((s.endereco.protocol === 'https:' || s.endereco.hostname === 'localhost') && /^[\w-]{43}$/.test(s.chave), 'Esta ligação não serve. Copie de novo, em Ajustes, no gerenciador de teste.');
    banco.salvarConfig({ licenca_servico: JSON.stringify({ endereco: s.endereco.origin, chave: s.chave }), licenca: '', licenca_em: '', licenca_problema: '' });
    lida = { texto: null, dados: null }; avisar('inicio'); return ver();
  }

  // O Admin colou o código da compra, ou o texto do arquivo de quem está sem internet
  async function ativar(digitado) {
    exigir(ligado(), 'O controle de licença ainda não está ligado nesta versão.');
    const t = String(digitado ?? '').replace(/\s+/g, ''); exigir(t, 'Cole o código da licença.');
    exigir(t.length < 20_000, 'Este arquivo não é uma licença.');
    if (/^GL1\./.test(t)) guardar(t, false); else guardar(await perguntar('ativar', texto(t.toUpperCase(), 'Código', 40)), true);
    return ver();
  }

  // Pergunta se algo mudou: módulo novo, mensalidade paga, troca de computador
  async function conferir() {
    const l = atual(); exigir(l, 'Este computador ainda não tem licença.');
    try { guardar(await perguntar('conferir', l.codigo), true); } catch (e) {
      // Só estes dois tiram a licença daqui. Qualquer outro erro é passageiro
      if (['trocado', 'codigo'].includes(e.motivo)) { banco.salvarConfig({ licenca: '', licenca_em: '', licenca_problema: e.message }); avisar('inicio'); }
      throw e;
    }
    return ver();
  }
  // Chamado de hora em hora. Depois de dar certo, só volta a perguntar no outro dia
  async function rotina() {
    if (!atual() || (banco.config().licenca_em || '').slice(0, 10) === hoje()) return;
    try { await conferir(); } catch (e) { console.error('Licença:', e.message); }
  }

  return { ver, resumo, lembrete, temModulo, exigirModulo, ativar, ligarTeste, conferir, rotina };
}
module.exports = { criarLicenca, abrir };
