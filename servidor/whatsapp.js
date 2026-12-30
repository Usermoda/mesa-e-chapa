// =====================================================================
// WHATSAPP: ofertas com dia e hora marcados
//
//   envio     o que a pessoa montou: texto, com ou sem o cardápio em PDF, quando e em que dias
//   mensagem  uma linha para cada cliente de cada envio, com o que aconteceu
//
// REGRAS (não mudar sem combinar):
//   - só recebe quem AUTORIZOU ofertas (clientes.ofertas = 1), conferido de novo na hora de mandar;
//   - no máximo uma oferta por dia para cada cliente;
//   - quem responde NÃO sai da lista sozinho;
//   - uma mensagem por vez, com intervalo, das 8h às 21h, com limite por dia;
//   - na dúvida se saiu, não manda de novo.
//
// Quem conversa com o WhatsApp é electron/whatsapp.js. Aqui ele chega como "zap".
// =====================================================================
const { agora } = require('./banco');
const { exigir, texto, inteiro, Aviso } = require('./util');
const Formatos = require('../telas/formatos.js');

const INTERVALO = 30_000; // entre uma mensagem e outra
const POR_DIA = 200;
const ABRE = '08:00', FECHA = '21:00', ULTIMA = '20:00'; // ULTIMA = o horário mais tarde que dá para marcar
const ATRASO = 3; // horas. O computador estava desligado na hora marcada? Depois disso a oferta não sai mais
const RODAPE = '\n\nPara não receber mais ofertas, responda NÃO.';
const PAROU = /^(nao|nao quero|nao quero mais|nao quero receber|parar|pare|sair)$/;
const simples = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]/g, '').trim();
const comPais = (n) => (n.length <= 11 ? '55' + n : n);

function criarWhatsApp({ banco, zap, fidelidade, fazerCardapio, avisar = () => {}, intervalo = INTERVALO }) {
  const { um, todos, executar, transacao } = banco;
  const ligado = () => banco.config().zap_ligado === '1';
  const situacao = () => (zap && ligado() ? zap.estado().situacao : 'desligado');
  // O programa fechou no meio de uma mensagem: pode ter saído. Não arriscamos mandar duas vezes
  executar("UPDATE zap_mensagens SET situacao = 'erro', erro = 'O programa fechou durante o envio' WHERE situacao = 'enviando'");

  // ---------- Os envios ----------
  const hoje = (d) => agora(d).slice(0, 10), hora = (d) => agora(d).slice(11, 16);
  const cai = (e, d) => (e.dia ? e.dia === hoje(d) : e.semana.split(',').includes(String(d.getDay())));
  function conferir(d, quando) {
    const e = { nome: texto(d.nome, 'Nome', 60), texto: texto(d.texto, 'Mensagem', 700), com_pdf: d.com_pdf ? 1 : 0, hora: texto(d.hora, 'Horário', 5), dia: '', semana: '' };
    exigir(/^([01]\d|2[0-3]):[0-5]\d$/.test(e.hora) && e.hora >= ABRE && e.hora <= ULTIMA, `Escolha um horário entre ${ABRE} e ${ULTIMA}.`);
    if (d.dia) {
      exigir(/^\d{4}-\d\d-\d\d$/.test(d.dia) && !Number.isNaN(Date.parse(d.dia)), 'Escolha o dia.');
      exigir(`${d.dia} ${e.hora}` > agora(quando).slice(0, 16), 'Este dia e horário já passaram.'); e.dia = d.dia;
    } else {
      const dias = [...new Set(Array.isArray(d.semana) ? d.semana : [])].map((x) => inteiro(x, 'dia da semana', 0, 6)); exigir(dias.length, 'Escolha pelo menos um dia da semana.'); e.semana = dias.sort().join(',');
    }
    return e;
  }
  function salvar(id, d, eu, quando = new Date()) {
    const e = conferir(d, quando);
    // Marcado para mais cedo hoje: começa só na próxima vez, senão sairia agora sem a pessoa esperar
    const rodou = !e.dia && e.hora <= hora(quando) && cai(e, quando) ? hoje(quando) : '';
    if (!id) return { id: executar('INSERT INTO zap_envios (nome, texto, com_pdf, hora, dia, semana, rodou_em, criado_em, funcionario_id) VALUES (?,?,?,?,?,?,?,?,?)', e.nome, e.texto, e.com_pdf, e.hora, e.dia, e.semana, rodou, agora(quando), eu.id).id };
    return transacao(() => {
      const antes = um("SELECT * FROM zap_envios WHERE id = ? AND situacao <> 'apagado'", id); exigir(antes, 'Envio não encontrado.', 404);
      exigir(!um("SELECT 1 FROM zap_mensagens WHERE envio_id = ? AND situacao IN ('fila','enviando')", id), 'Este envio está saindo agora. Pause antes de mudar.', 409);
      executar("UPDATE zap_envios SET nome = ?, texto = ?, com_pdf = ?, hora = ?, dia = ?, semana = ?, rodou_em = ?, aviso = '', situacao = 'ligado' WHERE id = ?", e.nome, e.texto, e.com_pdf, e.hora, e.dia, e.semana, antes.rodou_em === hoje(quando) && !e.dia ? antes.rodou_em : rodou, id);
      return { id };
    });
  }
  function mudarSituacao(id, para) {
    exigir(['ligado', 'pausado', 'apagado'].includes(para), 'Situação inválida.');
    return transacao(() => {
      const e = um("SELECT * FROM zap_envios WHERE id = ? AND situacao <> 'apagado'", id); exigir(e, 'Envio não encontrado.', 404);
      exigir(para !== 'ligado' || e.situacao !== 'terminado', 'Este envio já terminou. Mude o dia para usar de novo.');
      executar("UPDATE zap_envios SET situacao = ?, aviso = '' WHERE id = ?", para, id);
      if (para !== 'ligado') executar("UPDATE zap_mensagens SET situacao = 'cancelada' WHERE envio_id = ? AND situacao = 'fila'", id); // quem estava esperando não recebe mais
      return { ok: true };
    });
  }

  // Chegou a hora? Cria uma mensagem para cada cliente que autorizou
  function marcar(d) {
    executar("UPDATE zap_mensagens SET situacao = 'cancelada', erro = 'Não deu tempo no dia' WHERE situacao = 'fila' AND criada_em < ?", hoje(d)); // oferta de ontem não sai hoje
    for (const e of todos("SELECT * FROM zap_envios WHERE situacao = 'ligado' AND rodou_em < ?", hoje(d))) {
      const passou = e.dia && e.dia < hoje(d); if (!passou && (!cai(e, d) || hora(d) < e.hora)) continue;
      const [h, m] = e.hora.split(':').map(Number), tarde = passou || d.getHours() * 60 + d.getMinutes() > h * 60 + m + ATRASO * 60;
      if (!tarde && situacao() !== 'conectado') continue; // ainda dá tempo de conectar
      transacao(() => {
        const fim = e.dia ? 'terminado' : 'ligado';
        if (tarde) { executar("UPDATE zap_envios SET rodou_em = ?, situacao = ?, aviso = 'Não saiu: o computador estava desligado ou o WhatsApp desconectado na hora marcada.' WHERE id = ?", hoje(d), fim, e.id); return; }
        const n = executar(`INSERT INTO zap_mensagens (envio_id, cliente_id, criada_em) SELECT ?, c.id, ? FROM clientes c WHERE c.ofertas = 1 AND c.telefone <> ''
          AND NOT EXISTS (SELECT 1 FROM zap_mensagens m WHERE m.cliente_id = c.id AND m.criada_em >= ? AND m.situacao IN ('fila','enviando','enviada')) ORDER BY c.id`, e.id, agora(d), hoje(d)).linhas;
        executar('UPDATE zap_envios SET rodou_em = ?, situacao = ?, aviso = ? WHERE id = ?', hoje(d), fim, n ? '' : 'Não saiu: ninguém para receber neste dia.', e.id);
      });
      avisar();
    }
  }

  // ---------- Mandar ----------
  let ultima = 0, ocupado = false, erros = 0, guardado = null;
  // O mesmo PDF serve para todos por meia hora. Depois é feito de novo, porque um produto pode ter acabado
  async function pdf() { if (!guardado || Date.now() - guardado.em > 1_800_000) guardado = { em: Date.now(), dados: await fazerCardapio() }; return guardado.dados; }
  const nomeArquivo = () => `Cardapio ${banco.config().nome_restaurante.replace(/[\\/:*?"<>|]/g, ' ').trim()}.pdf`;
  const escrever = (t, nome) => t.replace(/\{nome\}/gi, () => nome.split(/\s+/)[0]) + RODAPE;

  async function passo(d = new Date()) {
    if (ocupado || !zap || !ligado()) return;
    ocupado = true;
    try {
      marcar(d);
      if (situacao() !== 'conectado' || Date.now() - ultima < intervalo || hora(d) < ABRE || hora(d) >= FECHA || enviadas(d) >= POR_DIA) return;
      const m = um("SELECT m.id, m.envio_id, e.texto, e.com_pdf, c.nome, c.telefone, c.ofertas FROM zap_mensagens m JOIN zap_envios e ON e.id = m.envio_id LEFT JOIN clientes c ON c.id = m.cliente_id WHERE m.situacao = 'fila' ORDER BY m.id LIMIT 1");
      if (!m) return;
      const por = (s, erro = '') => executar('UPDATE zap_mensagens SET situacao = ?, erro = ?, enviada_em = ? WHERE id = ?', s, erro, s === 'enviada' ? agora() : '', m.id);
      if (!m.ofertas) { por('cancelada', 'Não quer mais receber'); return; }
      let anexo; try { anexo = m.com_pdf ? await pdf() : null; } catch (e) { pausar(m.envio_id, `Parou: não consegui fazer o cardápio em PDF. ${e instanceof Aviso ? e.message : ''}`); return; }
      if (um('SELECT situacao FROM zap_mensagens WHERE id = ?', m.id)?.situacao !== 'fila') return; // pausaram enquanto o PDF era feito
      por('enviando'); ultima = Date.now();
      try { await zap.enviar({ telefone: comPais(m.telefone), texto: escrever(m.texto, m.nome), pdf: anexo, arquivo: nomeArquivo() }); por('enviada'); erros = 0; } catch (e) {
        if (e.desconectado) por('fila');
        else { por('erro', e.semWhatsApp ? e.message : 'O WhatsApp não confirmou'); if (!e.semWhatsApp && ++erros >= 3) { erros = 0; pausar(m.envio_id, 'Parou: três mensagens seguidas não saíram. Confira o WhatsApp no celular antes de ligar de novo.'); } }
      }
      avisar();
    } catch (e) { if (banco.db.isOpen) console.error('WhatsApp:', e); } finally { ocupado = false; }
  }
  function pausar(id, motivo) { mudarSituacao(id, 'pausado'); executar('UPDATE zap_envios SET aviso = ? WHERE id = ?', motivo.trim(), id); avisar(); }
  const enviadas = (d) => um("SELECT COUNT(*) AS n FROM zap_mensagens WHERE situacao IN ('enviada','enviando','erro') AND criada_em >= ?", hoje(d)).n;

  // Quem recebeu uma oferta nos últimos 7 dias e respondeu NÃO sai da lista
  function leu({ telefone, texto: resposta }) {
    if (!PAROU.test(simples(resposta))) return;
    const n = Formatos.limpar('telefone', telefone), iguais = Formatos.mesmos(n);
    for (const c of todos(`SELECT id FROM clientes c WHERE ofertas = 1 AND telefone IN (${iguais.map(() => '?')}) AND EXISTS (SELECT 1 FROM zap_mensagens m WHERE m.cliente_id = c.id AND m.situacao = 'enviada' AND m.enviada_em >= ?)`, ...iguais, agora(new Date(Date.now() - 7 * 864e5)))) {
      fidelidade.querOfertas(c.id, false); executar("UPDATE zap_mensagens SET situacao = 'cancelada', erro = 'Não quer mais receber' WHERE cliente_id = ? AND situacao = 'fila'", c.id); avisar();
    }
  }

  // ---------- Ligar e desligar ----------
  const precisa = () => exigir(zap, 'O WhatsApp só funciona com o programa instalado no computador.');
  function ligar() { precisa(); banco.salvarConfig({ zap_ligado: '1' }); zap.ligar(); return { ok: true }; }
  async function sair() { precisa(); await zap.sair(); banco.salvarConfig({ zap_ligado: '0' }); return { ok: true }; }
  // Uma mensagem só, para a pessoa ver no próprio celular como chega
  async function testar(d) {
    precisa(); const n = Formatos.limpar('telefone', d.telefone), problema = n ? Formatos.problema('telefone', n) : 'Falta o telefone com DDD'; exigir(!problema, problema + '.');
    exigir(situacao() === 'conectado', 'Conecte o WhatsApp primeiro.'); const t = texto(d.texto, 'Mensagem', 700), anexo = d.com_pdf ? await pdf() : null;
    try { await zap.enviar({ telefone: comPais(n), texto: escrever(t, 'Cliente'), pdf: anexo, arquivo: nomeArquivo() }); } catch (e) { throw new Aviso(e.semWhatsApp || e.desconectado ? e.message : 'O WhatsApp não confirmou o envio. Veja no celular se chegou.'); }
    return { ok: true };
  }
  function ver() {
    const e = zap && ligado() ? zap.estado() : { situacao: 'desligado' }, d = new Date();
    return { disponivel: !!zap, situacao: e.situacao, codigo: e.codigo || '', numero: e.numero || '', limite: POR_DIA, enviadas: enviadas(d), rodape: RODAPE.trim(),
      aceitam: um("SELECT COUNT(*) AS n FROM clientes WHERE ofertas = 1 AND telefone <> ''").n,
      envios: todos("SELECT id, nome, texto, com_pdf, hora, dia, semana, situacao, aviso FROM zap_envios WHERE situacao <> 'apagado' ORDER BY id DESC LIMIT 50").map((x) => {
        const u = um('SELECT MAX(criada_em) AS em FROM zap_mensagens WHERE envio_id = ?', x.id).em;
        const quantas = u ? Object.fromEntries(todos('SELECT situacao, COUNT(*) AS n FROM zap_mensagens WHERE envio_id = ? AND criada_em = ? GROUP BY situacao', x.id, u).map((l) => [l.situacao, l.n])) : {};
        return { ...x, semana: x.semana ? x.semana.split(',').map(Number) : [], ultima: u && { em: u, enviadas: quantas.enviada || 0, esperando: (quantas.fila || 0) + (quantas.enviando || 0), erros: quantas.erro || 0 } };
      }) };
  }
  // LGPD: some com o que sabemos da pessoa aqui. E o histórico de todos não passa de 90 dias
  const esquecer = (clienteId) => executar('DELETE FROM zap_mensagens WHERE cliente_id = ?', clienteId);
  const exportar = (clienteId) => todos('SELECT e.nome, e.texto, m.situacao, m.criada_em, m.enviada_em FROM zap_mensagens m JOIN zap_envios e ON e.id = m.envio_id WHERE m.cliente_id = ? ORDER BY m.id', clienteId);
  const faxina = () => executar('DELETE FROM zap_mensagens WHERE criada_em < ?', agora(new Date(Date.now() - 90 * 864e5)));

  if (zap) { zap.ouvir({ mudou: avisar, leu }); if (ligado()) zap.ligar(); else if (zap.estado().situacao !== 'desligado') zap.parar(); } // o segundo caso: trouxeram uma cópia de antes de ligar
  const relogio = setInterval(passo, 5000); relogio.unref();
  return { ver, ligar, sair, testar, salvar, mudarSituacao, passo, leu, esquecer, exportar, faxina, parar: () => { clearInterval(relogio); zap?.ouvir({ mudou: () => {}, leu: () => {} }); } };
}

module.exports = { criarWhatsApp, RODAPE };
