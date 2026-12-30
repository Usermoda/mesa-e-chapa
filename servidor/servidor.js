// =====================================================================
// SERVIDOR
// Entrega as telas (pasta "telas") e responde aos pedidos em /api/...
// Os celulares e o caixa conversam com ele pela rede do restaurante.
// =====================================================================
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const QRCode = require('qrcode');
const { abrirBanco, agora } = require('./banco');
const { Aviso, exigir, reais, texto, inteiro, lerCorpo, hashToken, comCidade } = require('./util');
const Acesso = require('./acesso');
const { pareceBebida } = require('./destaque');
const { criarImpressao } = require('./impressao');
const Papel = require('../telas/papel.js');
const Formatos = require('../telas/formatos.js');
const { criarFiscal } = require('./fiscal');
const { criarVendas } = require('./vendas');
const { criarSequencia } = require('./sequencia');
const { criarCozinha } = require('./cozinha');
const { criarIntegracoes } = require('./integracoes');
const { criarCopiaDeCardapio } = require('./copiar-cardapio');
const { criarCopia, abrir: abrirCopia } = require('./copia');
const { cardapioExemplo } = require('./exemplo');
const { criarEstoque } = require('./estoque');
const { criarFidelidade } = require('./fidelidade');
const { criarMapa, nomeDeBairro } = require('./mapa');
const { criarTaxas, conferirFaixas } = require('./taxa');
const { criarEntregador } = require('./rotas-entrega');
const { criarPedidosOnline, codigoReserva } = require('./pedidos-online');
const { criarWhatsApp } = require('./whatsapp');
const { montarCardapio } = require('./cardapio-pdf');
const { criarPublico } = require('./publico');
const { conferirSemana, lerSemana, resumo } = require('./horarios');
const { criarLicenca } = require('./licenca');
const { criarLojas } = require('./lojas');
const { lerEndereco, quemE, PROGRAMA } = require('./rede');
const TERMOS = require('./termos');
const MARCA = require('../marca.json');

const TELAS = path.join(__dirname, '..', 'telas');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp', '.pdf': 'application/pdf', '.mp4': 'video/mp4', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json', '.apk': 'application/vnd.android.package-archive' };

// Quem pode o quê. Cada tipo inclui os que vêm depois dele.
// O aplicativo Android vem junto com o programa. Rodando sem instalador, ele pode não existir.
const temApk = () => fs.existsSync(path.join(TELAS, 'baixar', 'Mesa-e-Chapa.apk'));

const NIVEL = { admin: 4, gestor: 3, atendente: 2, garcom: 1, motoboy: 0.5, cozinha: 0.5 }; // o motoboy e a cozinha não veem mesas nem cardápio: cada um só tem a própria tela

// Cadastros simples: colunas que a tela pode gravar e como conferir cada uma
const t = (nome, max, obrig = true) => (v) => texto(v, nome, max, obrig);
const n = (nome, min, max) => (v) => inteiro(v, nome, min, max);
const simNao = (v) => (v ? 1 : 0);
const fiscal = (nome, padrao) => (v) => { const x = texto(v, nome, 10, false); exigir(!x || padrao.test(x), `${nome} inválido.`); return x; };
const CADASTROS = {
  categorias: { nome: t('Nome', 40), setor_id: n('Setor', 1), ordem: n('Ordem', 0, 999), destacar: simNao },
  produtos: { nome: t('Nome', 80), categoria_id: n('Categoria', 1), preco: n('Preço', 0, 10_000_000), codigo: t('Código', 40, false), disponivel: simNao, descricao: t('Descrição', 200, false), online: simNao, alcoolico: simNao,
    controla_estoque: simNao, estoque_minimo: n('Avisar quando chegar em', 0, 1_000_000),
    ncm: fiscal('NCM', /^\d{8}$/), cest: fiscal('CEST', /^\d{7}$/), cfop: fiscal('CFOP', /^\d{4}$/), csosn_cst: fiscal('CSOSN/CST', /^\d{2,3}$/), origem: fiscal('Origem', /^[0-8]$/),
    unidade: t('Unidade', 6, false), cst_ibscbs: fiscal('CST IBS/CBS', /^\d{3}$/), cclasstrib: fiscal('cClassTrib', /^\d{6}$/) },
  opcoes: { nome: t('Nome', 60), categoria_id: n('Categoria', 1), produto_id: (v) => (v ? inteiro(v, 'Produto', 1) : null), preco: n('Preço', 0, 10_000_000) },
  bairros: { nome: t('Nome', 80), taxa: n('Taxa', 0, 10_000_000), por_km: simNao, cidade: (v) => { const x = texto(v, 'Cidade', 80, false); exigir(!x || / - [A-Z]{2}$/.test(x), 'Escolha a cidade.'); return x; } },
  setores: { nome: t('Nome', 40), impressora: (v) => impressoraValida(v), largura: (v) => { exigir(v === 58 || v === 80, 'Largura inválida.'); return v; } },
  formas_pagamento: { nome: t('Nome', 40), tipo: (v) => { exigir(['dinheiro', 'pix', 'debito', 'credito', 'outro'].includes(v), 'Tipo inválido.'); return v; } },
};
const impressoraValida = (v) => { const x = texto(v, 'Impressora', 200, false); exigir(!x.startsWith('rede:') || /^rede:\d{1,3}(\.\d{1,3}){3}(:\d{1,5})?$/.test(x), 'Endereço da impressora inválido. Exemplo: 192.168.0.50'); return x; };

// Conferência dos ajustes gerais
const liga = (v) => { exigir(v === '0' || v === '1', 'Opção inválida.'); return v; };
const numero = (nome, min, max) => (v) => { exigir(/^\d+$/.test(v) && +v >= min && +v <= max, `${nome}: use um número de ${min} a ${max}.`); return String(+v); };
const modelo = (tipo) => (v) => { if (!v) return ''; let lista; try { lista = JSON.parse(v); } catch { /* cai no aviso */ } exigir(Array.isArray(lista) && v.length < 20_000, 'Modelo de impressão inválido.'); return Papel.guardar(tipo, Papel.arrumar(tipo, lista)); };
const AJUSTES = {
  modelo_balcao: modelo('balcao'), modelo_cozinha: modelo('cozinha'), modelo_motoboy: modelo('motoboy'),
  logo_papel: (v) => { const d = Papel.lerLogo(v); exigir(!v || (d && ['n', 'g', 'e'].every((t) => Papel.desenhoValido(d[t]))), 'Logo do papel inválido.'); return v && JSON.stringify({ n: d.n, g: d.g, e: d.e }); },
  nome_programa: t('Nome do programa', 40), nome_restaurante: t('Nome do restaurante', 80), palavra_mesa: t('Como chamar a mesa', 20),
  cor: (v) => { exigir(/^#[0-9a-f]{6}$/i.test(v), 'Cor inválida.'); return v; }, letra: (v) => { exigir(['normal', 'grande', 'enorme'].includes(v), 'Tamanho inválido.'); return v; },
  logo: (v) => { exigir(v === '' || (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length < 700_000), 'Use uma imagem PNG ou JPG de até 500 KB.'); return v; },
  qtd_mesas: numero('Mesas', 1, 300), servico_pct: numero('Serviço', 0, 30), desconto_max: numero('Desconto', 0, 100), avisar_retirada: numero('Aviso de retirada', 0, 100_000_000),
  zerar_pedidos: (v) => { exigir(['dia', 'caixa'].includes(v), 'Escolha quando a numeração volta para 1.'); return v; }, zerar_hora: (v) => { exigir(/^([01]\d|2[0-3]):[0-5]\d$/.test(v), 'Escolha o horário em que a numeração volta para 1.'); return v; },
  usa_mesas: liga, usa_balcao: liga, usa_delivery: liga, pedir_inicial: liga, comprovante_auto: liga, ver_nota: liga, abrir_gaveta: liga, fechamento_cego: liga, rede_sem_acento: liga, estoque_bloquear: liga,
  impressora_caixa: impressoraValida, largura_papel: (v) => { exigir(v === '58' || v === '80', 'Largura inválida.'); return v; }, rodape_cupom: t('Mensagem no fim', 200, false),
  origem_rua: t('Rua do restaurante', 120, false), origem_numero: t('Número do restaurante', 20, false), origem_bairro: t('Bairro do restaurante', 80, false), taxa_km: conferirFaixas,
  loja_telefone: (v) => { const p = Formatos.problema('telefone', v); exigir(!p, `Telefone: ${p}.`); return Formatos.limpar('telefone', v); }, loja_cep: (v) => { const p = Formatos.problema('cep', v); exigir(!p, `${p}.`); return Formatos.limpar('cep', v); },
  loja_complemento: t('Complemento', 80, false), loja_cidade: t('Cidade', 80, false), loja_uf: (v) => { exigir(!v || /^[A-Z]{2}$/.test(v), 'Escolha o estado.'); return v; },
  nome_loja: t('Nome desta loja', 60, false), tipo_loja: (v) => { exigir(['unica', 'matriz', 'filial'].includes(v), 'Escolha uma opção.'); return v; },
  online_ligado: liga, online_aceitar: liga, online_som: liga, online_buscar: liga, online_minimo: numero('Pedido mínimo', 0, 100_000_000), online_horarios: conferirSemana,
  online_prazo: (v) => prazo(v, 'Prazo da entrega'), online_prazo_buscar: (v) => prazo(v, 'Prazo para buscar'),
  online_whatsapp: (v) => { const p = Formatos.problema('telefone', v); exigir(!p, `WhatsApp: ${p}.`); return Formatos.limpar('telefone', v); },
  online_chamada: t('Chamada do cartaz', 60, false), online_mensagem: (v) => { const x = v.replace(/[^\P{Cc}\n]/gu, '').trim(); exigir(x.length <= 600, 'Mensagem para o WhatsApp: use até 600 letras.'); return x; },
  fiscal_preparar: liga, fiscal_pedir_cpf: liga, cnpj: (v) => { const p = Formatos.problema('cnpj', v); exigir(!p, `${p}.`); return Formatos.mascara('cnpj', Formatos.limpar('cnpj', v)); }, razao_social: t('Razão social', 120, false), inscricao_estadual: t('Inscrição estadual', 20, false),
  regime_tributario: t('Regime tributário', 40, false), endereco_fiscal: t('Endereço', 200, false), municipio_ibge: fiscal('Código IBGE', /^\d{7}$/), uf: fiscal('UF', /^[A-Z]{2}$/),
  fid_vezes: numero('Pedidos', 2, 1000), fid_dias: numero('Dias sem pedir', 1, 3650), fid_valor: numero('Oferta', 1, 10_000_000), fid_valor_sumido: numero('Oferta', 1, 10_000_000), fid_validade: numero('Validade', 1, 365),
};
// "40 a 60" ou "45", em minutos
function prazo(v, nome) {
  const m = /^(\d{1,3})(?:\s*(?:a|-|até)\s*(\d{1,3}))?$/i.exec(v.trim());
  exigir(m && Number(m[1]) > 0 && (!m[2] || Number(m[2]) > Number(m[1])), `${nome}: escreva em minutos, assim: 40 a 60.`);
  return m[2] ? `${Number(m[1])} a ${Number(m[2])}` : String(Number(m[1]));
}
const SO_ADMIN = ['cnpj', 'razao_social', 'inscricao_estadual', 'regime_tributario', 'endereco_fiscal', 'municipio_ibge', 'uf', 'fiscal_preparar', 'tipo_loja', 'nome_loja'];

function criarServidor({ arquivoBanco, porta = 8090, sistema = {} }) {
  // Se alguém pediu para restaurar uma cópia, ela entra no lugar agora
  const restaurar = arquivoBanco + '.restaurar';
  if (arquivoBanco !== ':memory:' && fs.existsSync(restaurar)) {
    for (const f of ['', '-wal', '-shm']) if (fs.existsSync(arquivoBanco + f)) fs.renameSync(arquivoBanco + f, `${arquivoBanco}.antes${f}`);
    fs.renameSync(restaurar, arquivoBanco);
  }
  const banco = abrirBanco(arquivoBanco);
  const prova = crypto.randomBytes(16).toString('hex'); // número sorteado a cada vez que o programa liga

  // ---------- Avisos em tempo real: "algo mudou, atualize a tela" ----------
  const ouvintes = new Set();
  let agendado = false, recado = 'mudou';
  // avisar('inicio') = mudou também o nome, a cor ou as telas ligadas: o programa inteiro se atualiza
  const avisar = (tipo) => {
    if (tipo === 'inicio') recado = 'inicio';
    if (agendado) return;
    agendado = true;
    setTimeout(() => { agendado = false; for (const r of ouvintes) r.write(`data: ${recado}\n\n`); recado = 'mudou'; }, 60).unref();
  };
  const VIVO = 'event: vivo\ndata: 1\n\n'; // o aparelho que fica sem ouvir isto sabe que a ligação parou
  const batida = setInterval(() => { for (const r of ouvintes) r.write(VIVO); }, 15_000); batida.unref();

  const licenca = criarLicenca({ banco, avisar, versao: sistema.versao, ...sistema.licenca }), { temModulo } = licenca;
  const fidelidade = criarFidelidade(banco, temModulo);
  const sequencia = criarSequencia(banco);
  const impressao = criarImpressao(banco, avisar, () => banco.config().endereco_online || enderecosCelular()[0], fidelidade, sequencia);
  const notas = criarFiscal(banco);
  const estoque = criarEstoque(banco);
  const mapa = criarMapa(arquivoBanco === ':memory:' ? ':memory:' : path.join(path.dirname(arquivoBanco), 'mapa.db'), sistema.mapa);
  const taxas = criarTaxas(banco, mapa);
  const cozinha = criarCozinha(banco, impressao.titulo);
  const vendas = criarVendas(banco, impressao, notas, estoque, fidelidade, taxas, sequencia, cozinha);
  const entregador = criarEntregador(banco, vendas, mapa, taxas), { principal, restaurante } = taxas;
  const daqui = (cidade) => (cidade === principal() ? '' : cidade); // no cadastro, a cidade do restaurante fica vazia
  // A cidade do restaurante precisa ter mapa: se a escolhida não baixou, vale a primeira que tem
  const acertarPrincipal = () => { const { mapas } = mapa.situacao(); if (mapas.length && !mapas.some((m) => m.rotulo === principal())) banco.salvarConfig({ mapa_uf: mapas[0].uf, mapa_cidade: mapas[0].cidade }); };
  acertarPrincipal();
  // Liga um bairro do mapa a um do cadastro: mesmo nome ou, na falta dele, "Centro" para "Centro Histórico"
  function acharBairro() {
    const nossos = banco.todos('SELECT id, nome, taxa, cidade, por_km FROM bairros WHERE ativo = 1').map((b) => ({ ...b, chave: nomeDeBairro(b.nome) }));
    return (chave, cidade, parecido) => { const la = nossos.filter((b) => b.cidade === cidade), perto = parecido ? la.filter((b) => chave.startsWith(b.chave + ' ')) : [];
      return la.find((b) => b.chave === chave) || (perto.length === 1 ? perto[0] : null); };
  }
  // Pedido esperando alguém aceitar: o programa do computador mostra o aviso do Windows, se a janela não estiver na frente
  const chegou = (v) => { try { sistema.pedidoNovo?.(`${v.canal || 'Cardápio online'}: pedido ${v.rotulo}, ${reais(v.total)}`); } catch (e) { console.error('Aviso do Windows:', e.message); } };
  const online = criarPedidosOnline(banco, vendas, fidelidade, taxas, chegou, sistema.avisosCelular, temModulo), provaPublica = crypto.randomBytes(16).toString('hex');
  const publico = criarPublico({ banco, online, avisar: () => avisar('mudou'), prova: provaPublica, ruaNosBairros, atende, rede: () => lojas.rede() });
  // Usado aqui dentro (/api/rua) e no cardápio online
  function ruaNosBairros({ rua, numero, daqui: soDaqui = false }) {
    const r = mapa.sugerir({ rua: String(rua || '').slice(0, 120), numero: String(numero || '').slice(0, 20), cidade: soDaqui ? principal() : '' }), nosso = acharBairro();
    const opcoes = r.opcoes.map(({ chave, ...o }) => { const cidade = daqui(o.cidade), b = nosso(chave, cidade, true); return { ...o, cidade, id: b?.id || null, taxa: b ? taxas.calcular({ rua: o.rua, numero }, b).taxa : null, por_km: b?.por_km || 0, rotulo: comCidade(b?.nome || o.bairro, cidade) }; });
    return { certo: r.certo, opcoes, semMapa: mapa.situacao().mapas.every((m) => m.antigo) };
  }
  // O aplicativo do cliente pergunta a cada loja do mesmo dono: você entrega neste endereço? A que distância fica?
  // entrega = null quando não dá para saber (sem mapa, ou rua que não está nele)
  function atende({ rua, numero, cidade }) {
    const igual = (a, b) => nomeDeBairro(a) === nomeDeBairro(b), { opcoes } = ruaNosBairros({ rua, numero });
    const nesta = opcoes.filter((o) => !cidade || igual(o.cidade || principal(), String(cidade).slice(0, 80))), entregamos = nesta.filter((o) => o.id), o = entregamos[0] || nesta[0];
    if (!o) return { entrega: null, km: null };
    const aqui = taxas.restaurante(), la = aqui && mapa.localizar({ rua: o.rua, numero: String(numero || '').slice(0, 20), bairro: o.bairro, cidade: o.cidade || principal() });
    return { entrega: entregamos.length > 0, km: la ? taxas.emKm(aqui, la) : null, taxa: entregamos.length ? o.taxa : null, rua: o.rua, bairro_id: entregamos.length === 1 ? o.id : null }; // rua que passa por dois bairros: o cliente escolhe depois
  }
  // O cardápio de agora em PDF: para baixar e para mandar no WhatsApp
  async function fazerCardapio() {
    exigir(sistema.pdf, 'O PDF só é feito com o programa instalado no computador.');
    const c = banco.config(), loja = online.loja(); exigir(loja.produtos.length, 'Nenhum produto disponível agora. Confira em Ajustes, Cardápio.');
    const fotos = Object.fromEntries(loja.produtos.filter((p) => p.foto).map((p) => [p.id, banco.um('SELECT tipo, imagem FROM produto_fotos WHERE produto_id = ?', p.id)]));
    const letra = fs.readFileSync(path.join(TELAS, 'lib', 'figtree.woff2')), quando = agora().slice(0, 10).split('-').reverse().join('/');
    return sistema.pdf(montarCardapio({ loja, logo: c.logo, fotos, letra, endereco: online.estado(c).ligado ? c.online_endereco : '', quando }));
  }
  const whatsapp = criarWhatsApp({ banco, zap: sistema.whatsapp, fidelidade, fazerCardapio, avisar: () => avisar('mudou') });
  const integracoes = criarIntegracoes(banco, vendas, avisar, { ...sistema.integracoes, chegou, temModulo });

  // Cofre: guarda segredos (senha da cópia) cifrados pelo Windows
  const cofre = sistema.cofre || { guardar: (x) => 'aberto:' + x, abrir: (x) => x.replace(/^aberto:/, '') };
  integracoes.definirCofre(cofre);
  const copiador = criarCopiaDeCardapio({ banco, integracoes, buscar: sistema.integracoes?.buscar });
  const segredo = (chave) => { const l = banco.um('SELECT valor FROM config WHERE chave = ?', chave); if (!l?.valor) return ''; try { return cofre.abrir(l.valor); } catch { return ''; } };
  const lojas = criarLojas({ banco, cadastros: CADASTROS, segredo, guardar: (x) => cofre.guardar(x), avisar, versao: sistema.versao,
    enderecoDaqui: () => { const o = banco.config().endereco_online; return { endereco: o || enderecosCelular()[0] || '', internet: !!o }; }, ondeEstamos: () => taxas.restaurante() });
  const copia = arquivoBanco === ':memory:' ? null : criarCopia(banco, arquivoBanco, () => segredo('senha_copia'));
  const rotina = () => {
    licenca.rotina();
    try {
      // Papéis velhos têm nome e endereço de cliente: apagamos depois de 7 dias
      banco.executar('DELETE FROM impressoes WHERE em < ?', agora(new Date(Date.now() - 7 * 864e5)));
      banco.executar('DELETE FROM sessoes WHERE criada_em < ?', agora(new Date(Date.now() - 30 * 864e5)));
      online.faxina(); whatsapp.faxina();
      if (copia && !copia.feitaHoje()) copia.fazer();
    } catch (e) { console.error('Rotina diária:', e.message); }
  };
  rotina();
  const relogio = setInterval(rotina, 3600e3); relogio.unref();

  // ---------- Entrar e sair ----------
  const limite = Acesso.criarLimite(), naVez = Acesso.criarFila();
  const semDono = Acesso.hashSenha(crypto.randomBytes(16).toString('hex')); // para usuário que não existe demorar o mesmo tempo
  const livre = (usuario, meuId = 0) => !banco.um('SELECT 1 FROM funcionarios WHERE usuario = ? AND ativo = 1 AND id <> ?', usuario, meuId);
  // O que contar quando a senha está errada: a pessoa e, vindo da internet, também o aparelho
  const chavesLimite = (req, usuario) => (Acesso.daInternet(req) ? [['internet:' + usuario, 5, 60], ['ip:' + String(req.headers['cf-connecting-ip'] || '').slice(0, 45), 20, 60]] : [['rede:' + usuario, 5, 5]]);

  const entrar = (req, corpo) => naVez(async () => {
    exigir(typeof corpo.usuario === 'string' && typeof corpo.senha === 'string', 'O programa foi atualizado. Feche esta tela e abra de novo.');
    const usuario = Acesso.paraUsuario(corpo.usuario), chaves = chavesLimite(req, usuario), online = Acesso.daInternet(req);
    limite.conferir(chaves);
    const f = banco.um('SELECT * FROM funcionarios WHERE usuario = ? AND ativo = 1', usuario);
    const certa = corpo.senha.length <= 64 && await Acesso.conferirSenha(corpo.senha, f ? f.pin_hash : await semDono);
    // Senha provisória ou do sistema antigo é curta: só vale dentro do restaurante. A resposta é a mesma de
    // senha errada, para não contar nada a quem está tentando adivinhar.
    if (!f || !certa || (online && f.trocar_pin)) {
      limite.errou(chaves);
      throw new Aviso(online ? 'Usuário ou senha errados. Se é o seu primeiro acesso, entre uma vez pelo Wi-Fi do restaurante.' : 'Usuário ou senha errados. Tente de novo.', 401);
    }
    limite.acertou(chaves.slice(0, 1));
    return { f, token: novaSessao(f.id) };
  });

  // Cada pessoa escolhe o próprio usuário e a própria senha
  const criarAcesso = (req, corpo, eu) => naVez(async () => {
    const f = banco.um('SELECT * FROM funcionarios WHERE id = ? AND ativo = 1', eu.id);
    exigir(f, 'Entre de novo.', 401);
    const usuario = corpo.usuario === undefined ? f.usuario : Acesso.regraUsuario(corpo.usuario);
    const senha = Acesso.regraSenha(corpo.senha, usuario);
    exigir(livre(usuario, f.id), 'Este usuário já existe. Escolha outro.', 409);
    if (!f.trocar_pin) { // fora do primeiro acesso, confere quem está pedindo
      const chaves = chavesLimite(req, f.usuario); limite.conferir(chaves);
      if (!(await Acesso.conferirSenha(String(corpo.atual ?? '').slice(0, 64), f.pin_hash))) { limite.errou(chaves); throw new Aviso('A senha atual está errada.'); }
      exigir(corpo.atual !== senha, 'Escolha uma senha diferente da atual.');
    }
    const hash = await Acesso.hashSenha(senha);
    return banco.transacao(() => {
      exigir(livre(usuario, f.id), 'Este usuário já existe. Escolha outro.', 409);
      // Se o Admin gerou outra senha enquanto a pessoa digitava, vale a do Admin
      exigir(banco.executar('UPDATE funcionarios SET usuario = ?, pin_hash = ?, trocar_pin = 0 WHERE id = ? AND pin_hash = ? AND ativo = 1', usuario, hash, f.id, f.pin_hash).linhas, 'Entre de novo.', 401);
      banco.executar('DELETE FROM sessoes WHERE funcionario_id = ?', f.id); // derruba quem entrou com a senha antiga
      return novaSessao(f.id);
    });
  });
  function novaSessao(id) {
    const token = crypto.randomBytes(32).toString('base64url');
    banco.executar('INSERT INTO sessoes (token_hash, funcionario_id, criada_em) VALUES (?,?,?)', hashToken(token), id, agora());
    return token;
  }
  const lerCookie = (req) => /(?:^|;\s*)sessao=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
  function quem(req) {
    const c = lerCookie(req);
    return c && banco.um('SELECT f.id, f.nome, f.usuario, f.papel, f.trocar_pin FROM sessoes s JOIN funcionarios f ON f.id = s.funcionario_id WHERE s.token_hash = ? AND f.ativo = 1', hashToken(c));
  }
  const { local, daInternet } = Acesso;
  const naCozinha = (eu) => exigir(eu.papel !== 'motoboy', 'Você não tem permissão para isto.', 403);
  const soMotoboy = (eu) => exigir(eu.papel === 'motoboy', 'Esta tela é do motoboy.', 403);

  function configPublica() {
    const c = banco.config();
    // fidelidade = existe campanha ou cupom ligado: sem isso, o caixa e o delivery não mostram os botões
    return Object.fromEntries([['fidelidade', fidelidade.ligada() ? '1' : '0'], ...['nome_programa', 'nome_restaurante', 'logo', 'cor', 'letra', 'palavra_mesa', 'qtd_mesas', 'usa_mesas', 'usa_balcao', 'usa_delivery', 'servico_pct', 'pedir_inicial', 'fechamento_cego', 'avisar_retirada', 'fiscal_pedir_cpf', 'estoque_bloquear', 'comprovante_auto', 'ver_nota', 'online_som', 'tipo_loja', 'nome_loja'].map((k) => [k, c[k]])]);
  }

  // Ícone do cardápio online: quem desenha é a tela (telas/icone-online.js), porque aqui não há como abrir uma imagem.
  // A marca muda quando o logo ou a cor mudam. Só pedimos o desenho a quem pode mexer nos Ajustes
  const marcaDoIcone = (c) => hashToken('1' + c.cor + c.logo).slice(0, 12); // o "1" muda se o desenho do ícone mudar
  const iconeFalta = (eu) => { if (!eu || eu.trocar_pin || !['gestor', 'admin'].includes(eu.papel)) return ''; const c = banco.config(), m = marcaDoIcone(c); return c.configurado === '1' && c.online_icone_de !== m ? m : ''; };

  // ---------- Primeira configuração ----------
  async function configurar(d) {
    const aindaNao = () => exigir(banco.config().configurado !== '1', 'O sistema já foi configurado.', 409);
    aindaNao();
    const usuario = Acesso.regraUsuario(d.usuario || 'admin'), senha = Acesso.regraSenha(d.senha, usuario);
    // Vendedor e Garçom nascem com senha provisória sorteada: criam a deles ao entrar
    const provisorias = [['Vendedor', 'atendente'], ['Garçom', 'garcom']].map(([nome, papel]) => ({ nome, papel, senha: Acesso.senhaProvisoria() }));
    const hashes = await Promise.all([senha, ...provisorias.map((p) => p.senha)].map(Acesso.hashSenha)); // antes da gravação, porque demora
    exigir(!TERMOS.versao || d.aceite === TERMOS.versao, 'É preciso aceitar os termos de uso.');
    return banco.transacao(() => {
      aindaNao();
      banco.salvarConfig({ configurado: '1', nome_restaurante: AJUSTES.nome_restaurante(d.nome_restaurante),
        qtd_mesas: AJUSTES.qtd_mesas(String(d.qtd_mesas)),
        // De onde saem as entregas: serve para a rota e para a taxa por quilometragem
        origem_rua: texto(d.origem_rua, 'Rua do restaurante', 120), origem_numero: texto(d.origem_numero, 'Número do restaurante', 20), origem_bairro: AJUSTES.origem_bairro(d.origem_bairro),
        ...Object.fromEntries(['loja_telefone', 'loja_cep', 'loja_complemento', 'loja_cidade', 'loja_uf', 'nome_loja'].map((k) => [k, AJUSTES[k](String(d[k] ?? ''))])), tipo_loja: AJUSTES.tipo_loja(d.tipo_loja || 'unica'), impressora_caixa: impressoraValida(d.impressora_caixa) });
      const inserir = (nome, usuario, papel, hash, trocar) => banco.executar('INSERT INTO funcionarios (nome, usuario, papel, pin_hash, trocar_pin) VALUES (?,?,?,?,?)', nome, usuario, papel, hash, trocar).id;
      const admin = inserir(texto(d.nome_admin || 'Admin', 'Nome', 40), usuario, 'admin', hashes[0], 0);
      for (const [i, p] of provisorias.entries()) { p.usuario = Acesso.usuarioLivre(p.nome, (u) => !livre(u)); inserir(p.nome, p.usuario, p.papel, hashes[i + 1], 1); }
      banco.executar("INSERT INTO setores (nome, impressora) VALUES ('Cozinha', ?)", impressoraValida(d.impressora_cozinha));
      for (const [nome, tipo] of [['Dinheiro', 'dinheiro'], ['Pix', 'pix'], ['Cartão de débito', 'debito'], ['Cartão de crédito', 'credito']]) banco.executar('INSERT INTO formas_pagamento (nome, tipo) VALUES (?,?)', nome, tipo);
      if (d.exemplo) cardapioExemplo(banco);
      if (TERMOS.versao) banco.executar('INSERT INTO aceites (versao, funcionario_id, em) VALUES (?,?,?)', TERMOS.versao, admin, agora());
      return { token: novaSessao(admin), provisorias: provisorias.map(({ nome, usuario, senha }) => ({ nome, usuario, senha })) };
    });
  }

  // ---------- Clientes ----------
  // Confere o telefone de um cliente. atual = o cadastro que já existe: o número antigo dele continua valendo, em qualquer formato
  const telefoneCerto = (v, atual) => {
    const n = Formatos.limpar('telefone', v);
    if (atual && n === Formatos.limpar('telefone', atual.telefone)) return atual.telefone;
    const problema = n ? Formatos.problema('telefone', n) : 'Falta o telefone com DDD'; exigir(!problema, problema + '.'); return n;
  };
  const comTelefone = (n) => { const m = Formatos.mesmos(n); return banco.um(`SELECT id FROM clientes WHERE telefone IN (${m.map(() => '?')}) ORDER BY telefone = ? DESC, id`, ...m, n); };
  const cliente = (id) => {
    const c = banco.um('SELECT id, nome, telefone, criado_em, ofertas FROM clientes WHERE id = ?', id);
    exigir(c, 'Cliente não encontrado.', 404);
    c.enderecos = banco.todos('SELECT e.*, b.nome AS bairro, b.cidade, b.taxa, b.por_km FROM enderecos e JOIN bairros b ON b.id = e.bairro_id WHERE e.cliente_id = ? AND e.ativo = 1 ORDER BY e.id', id).map((e) => ({ ...e, ...taxas.calcular(e, { ...e, nome: e.bairro }), bairro: comCidade(e.bairro, e.cidade) }));
    return c;
  };
  function salvarEndereco(clienteId, d) {
    const bairro = banco.um('SELECT id FROM bairros WHERE id = ? AND ativo = 1', inteiro(d.bairro_id, 'bairro', 1));
    exigir(bairro, 'Escolha o bairro.');
    return banco.executar('INSERT INTO enderecos (cliente_id, apelido, rua, numero, bairro_id, complemento, referencia) VALUES (?,?,?,?,?,?,?)', clienteId, texto(d.apelido || 'Casa', 'Apelido', 30),
      texto(d.rua, 'Rua', 120), texto(d.numero, 'Número', 20), bairro.id, texto(d.complemento, 'Complemento', 80, false), texto(d.referencia, 'Ponto de referência', 120, false)).id;
  }
  // Apaga os dados da pessoa, mas mantém as vendas (exigência contábil)
  function apagarCliente(id, eu) {
    banco.transacao(() => {
      cliente(id);
      exigir(!banco.um("SELECT 1 FROM vendas WHERE cliente_id = ? AND status = 'aberta'", id), 'Este cliente tem pedido em andamento.');
      banco.executar("UPDATE vendas SET cliente_id = NULL, endereco = '' WHERE cliente_id = ?", id);
      banco.executar('DELETE FROM enderecos WHERE cliente_id = ?', id);
      fidelidade.esquecer(id); whatsapp.esquecer(id);
      banco.executar('DELETE FROM clientes WHERE id = ?', id);
      banco.executar("DELETE FROM impressoes WHERE status <> 'pendente'");
      vendas.anotar(eu, 'apagou cadastro de cliente');
    });
  }

  // Abre o endereço pela internet e vê em qual dos nossos servidores ele chegou
  async function provaDe(endereco) {
    try { const r = await (sistema.buscarOnline || fetch)(endereco + '/api/prova', { redirect: 'manual', signal: AbortSignal.timeout(10_000) }); return r.ok ? (await r.json()).prova : ''; } catch { return ''; }
  }

  const enderecosRede = () => Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.'))
    .map((i) => i.address).sort((a, b) => Number(b.startsWith('192.168.')) - Number(a.startsWith('192.168.')));

  const enderecosClientes = () => { const p = publico.porta(); return p ? enderecosRede().map((ip) => `http://${ip}:${p}`) : []; }; // o cardápio online no Wi-Fi
  const enderecosCelular = () => { const p = servidor.address()?.port; return p ? enderecosRede().map((ip) => `http://${ip}:${p}`) : []; };

  // =================================================================
  // ROTAS: [método, endereço, nível mínimo (0 = sem entrar), função]
  // A função recebe { corpo, p (números do endereço), eu, req, busca }
  // =================================================================
  const ROTAS = [
    ['GET', '/api/inicio', 0, ({ req, eu }) => ({ configurado: banco.config().configurado === '1', local: local(req), termos: TERMOS.versao, config: configPublica(), versao: sistema.versao || 'teste', marca: MARCA.nome, apk: temApk(), licenca: { texto: licenca.resumo(), lembrete: eu?.papel === 'admin' ? licenca.lembrete() : '' }, pode_terminal: !!sistema.virarTerminal && local(req), versao_nova: (local(req) && sistema.atualizacao?.().pronta) || '',
      eu: eu || null, internet: daInternet(req), icone_falta: iconeFalta(eu),
      usuarios: [] })], // até a 0.4 vinha a lista de nomes. Vazia, para um celular que ainda está com a tela antiga não travar
    // Usado para conferir se o endereço do túnel chega mesmo neste computador
    ['GET', '/api/prova', 0, ({ req }) => { const c = banco.config(); return { prova, programa: PROGRAMA, ...(daInternet(req) ? {} : { loja_id: c.loja_id, nome: c.configurado === '1' ? c.nome_restaurante : '', loja: c.nome_loja, configurado: c.configurado === '1' }) }; }],
    // Este computador vai ser só um terminal: acha o principal e passa a abrir as telas de lá
    ['GET', '/api/instalar/principais', 0, async ({ req }) => { podeTerminal(req); return sistema.procurarPrincipais(); }],
    ['POST', '/api/instalar/terminal', 0, async ({ req, corpo }) => {
      podeTerminal(req); exigir(['completo', 'retaguarda'].includes(corpo.uso), 'Escolha para que serve este computador.');
      const endereco = lerEndereco(corpo.endereco, porta), achado = await quemE(endereco, 10_000);
      exigir(achado, 'Não achei o programa neste endereço. Confira se o computador principal está ligado, na mesma rede e com o programa aberto.');
      exigir(achado.configurado, 'O computador principal ainda não foi configurado. Termine a configuração lá e volte aqui.');
      exigir(achado.id !== banco.config().loja_id, 'Este endereço é deste mesmo computador. Use o endereço do computador principal.');
      setTimeout(() => sistema.virarTerminal({ endereco, id: achado.id, uso: corpo.uso }), 300); return { ok: true };
    }],
    ['GET', '/api/instalar/impressoras', 0, async ({ req }) => { exigir(local(req) && banco.config().configurado !== '1', 'Sem permissão.', 403); return (await sistema.impressoras?.()) || []; }],
    ['POST', '/api/instalar', 0, async ({ req, corpo, res }) => {
      exigir(local(req), 'Faça a primeira configuração no computador principal.', 403);
      const r = await configurar(corpo); porCookie(req, res, r.token); return { provisorias: r.provisorias };
    }],
    ['POST', '/api/instalar/restaurar', 0, ({ req, corpo }) => {
      exigir(local(req) && banco.config().configurado !== '1', 'Só dá para restaurar antes de configurar.', 403);
      abrirCopia(texto(corpo.arquivo, 'Arquivo', 500), String(corpo.senha || ''), restaurar);
      setTimeout(() => sistema.reiniciar?.(), 500); return { ok: true };
    }],
    ['POST', '/api/entrar', 0, async ({ req, corpo, res }) => { const { f, token } = await entrar(req, corpo); porCookie(req, res, token); return { id: f.id, nome: f.nome, papel: f.papel, trocar_pin: f.trocar_pin }; }],
    ['POST', '/api/sair', 0, ({ req, res }) => { const c = lerCookie(req); if (c) banco.executar('DELETE FROM sessoes WHERE token_hash = ?', hashToken(c)); porCookie(req, res, '', 0); return { ok: true }; }],
    ['POST', '/api/minha-senha', 0.5, async ({ req, corpo, eu, res }) => { porCookie(req, res, await criarAcesso(req, corpo, eu)); return { ok: true }; }],

    ['GET', '/api/cardapio', 1, () => ({ categorias: banco.todos('SELECT id, nome FROM categorias WHERE ativo = 1 ORDER BY ordem, id'),
      produtos: banco.todos('SELECT p.id, p.categoria_id, p.nome, p.preco, p.disponivel, p.foto, CASE WHEN p.controla_estoque = 1 THEN p.estoque END AS estoque FROM produtos p JOIN categorias c ON c.id = p.categoria_id AND c.ativo = 1 WHERE p.ativo = 1 ORDER BY p.nome COLLATE NOCASE'),
      opcoes: banco.todos('SELECT id, categoria_id, produto_id, nome, preco FROM opcoes WHERE ativo = 1 ORDER BY preco, id'),
      formas: banco.todos('SELECT id, nome, tipo FROM formas_pagamento WHERE ativo = 1 ORDER BY id') })],

    // A foto entra pronta e pequena (a tela já diminuiu). O código em produtos.foto muda junto,
    // então o celular pode guardar a imagem e só baixa de novo quando ela for trocada.
    ['GET', '/api/produtos/:n/foto', 1, ({ p, res }) => {
      const f = banco.um('SELECT tipo, imagem FROM produto_fotos WHERE produto_id = ?', p[0]); exigir(f, 'Este produto não tem foto.', 404);
      res.writeHead(200, { 'Content-Type': f.tipo, 'Cache-Control': 'private, max-age=31536000, immutable' }); res.end(f.imagem);
    }],
    ['POST', '/api/produtos/:n/foto', 3, ({ p, corpo }) => {
      const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+=*)$/.exec(corpo.imagem || '');
      exigir(m && m[2].length < 400_000, 'Use uma foto JPG ou PNG.'); lojas.conferirDono('produtos', p[0], null);
      const codigo = crypto.randomBytes(6).toString('hex');
      return banco.transacao(() => {
        exigir(banco.executar('UPDATE produtos SET foto = ? WHERE id = ? AND ativo = 1', codigo, p[0]).linhas, 'Produto não encontrado.', 404);
        banco.executar('INSERT INTO produto_fotos (produto_id, tipo, imagem) VALUES (?,?,?) ON CONFLICT(produto_id) DO UPDATE SET tipo = excluded.tipo, imagem = excluded.imagem', p[0], m[1], Buffer.from(m[2], 'base64'));
        return { foto: codigo };
      });
    }],
    ['DELETE', '/api/produtos/:n/foto', 3, ({ p }) => banco.transacao(() => { lojas.conferirDono('produtos', p[0], null); banco.executar("UPDATE produtos SET foto = '' WHERE id = ?", p[0]); banco.executar('DELETE FROM produto_fotos WHERE produto_id = ?', p[0]); return { ok: true }; })],

    // Mesas
    ['GET', '/api/mesas', 1, () => vendas.mesas()],
    ['GET', '/api/mesas/:n', 1, ({ p }) => { vendas.mesaValida(p[0]); const id = vendas.daMesa(p[0]); return id ? vendas.ler(id) : null; }],
    ['POST', '/api/mesas/:n/pedido', 1, ({ p, corpo, eu }) => vendas.pedirNaMesa(p[0], corpo, eu)],
    ['POST', '/api/mesas/:n/conta', 1, ({ p }) => { const v = vendas.querConta(p[0]); impressao.conta(v); return v; }],
    ['POST', '/api/mesas/:n/trocar', 1, ({ p, corpo }) => vendas.trocarMesa(p[0], inteiro(corpo.para, 'mesa', 1, 999))],
    ['POST', '/api/mesas/:n/juntar', 1, ({ p, corpo }) => vendas.juntarMesas(p[0], corpo.mesas)],
    ['POST', '/api/mesas/:n/separar', 1, ({ p }) => vendas.separarMesa(p[0])],

    // Vendas e pagamentos
    ['GET', '/api/vendas/abertas', 2, () => vendas.abertas()],
    ['GET', '/api/vendas/:n', 2, ({ p }) => vendas.ler(p[0])],
    ['POST', '/api/vendas', 2, ({ corpo, eu }) => vendas.novaVenda(corpo, eu)],
    ['POST', '/api/vendas/:n/pagar', 2, ({ p, corpo, eu }) => entregador.fecharEntregue(vendas.pagar(p[0], corpo, eu))],
    ['POST', '/api/vendas/:n/cozinha', 2, ({ p }) => vendas.mandarParaCozinha(p[0])],
    ['POST', '/api/vendas/:n/servico', 2, ({ p, corpo }) => vendas.servico(p[0], !!corpo.cobrar)],
    ['POST', '/api/vendas/:n/desconto', 2, ({ p, corpo, eu }) => entregador.fecharEntregue(vendas.desconto(p[0], corpo.valor, eu))],
    ['POST', '/api/vendas/:n/imprimir', 2, ({ p }) => { impressao.conta(vendas.ler(p[0])); return { ok: true }; }],
    ['GET', '/api/vendas/:n/nota', 2, ({ p }) => impressao.verConta(vendas.ler(p[0]))],
    ['GET', '/api/vendas/:n/cupom', 2, ({ p, busca }) => ({ dados: impressao.contaEscPos(vendas.ler(p[0]), busca.get('largura') === '80' ? 80 : 58).toString('base64') })],
    ['POST', '/api/vendas/:n/itens/:n/cancelar', 2, ({ p, corpo, eu }) => vendas.cancelarItem(p[0], p[1], corpo.motivo, eu)],
    ['POST', '/api/vendas/:n/cancelar', 3, ({ p, corpo, eu }) => vendas.cancelar(p[0], corpo.motivo, eu)],

    // Quem é o cliente da conta e qual cupom usar (contas de mesa e balcão que já estão abertas)
    ['POST', '/api/vendas/:n/cliente', 2, ({ p, corpo }) => vendas.clienteECupom(p[0], corpo)],

    // Fidelidade e cupons
    // GET porque a tela pergunta enquanto a pessoa monta o pedido, e nada é gravado. itens = [[produto, preço], ...]
    ['GET', '/api/fidelidade/ver', 2, ({ busca }) => {
      const n = (k) => inteiro(Number(busca.get(k) || 0), k); let itens = [];
      try { itens = JSON.parse(busca.get('itens') || '[]'); } catch { /* fica vazio e cai no aviso de baixo */ }
      exigir(Array.isArray(itens) && itens.length <= 100 && itens.every((i) => Array.isArray(i)), 'Itens inválidos.');
      return fidelidade.ver({ codigo: busca.get('codigo') ?? undefined, cliente_id: n('cliente') || null, tipo: busca.get('tipo') || '', subtotal: n('subtotal'), taxa: n('taxa'), itens: itens.map(([produto_id, preco]) => ({ produto_id: inteiro(produto_id, 'produto', 1), preco: inteiro(preco, 'preço') })) });
    }],
    ['GET', '/api/fidelidade/cliente/:n', 2, ({ p }) => { cliente(p[0]); return fidelidade.doCliente(p[0]); }],
    ['GET', '/api/fidelidade', 3, () => fidelidade.listar()],
    ['POST', '/api/fidelidade/campanhas', 3, ({ corpo }) => { licenca.exigirModulo('fidelidade'); return fidelidade.salvarCampanha(0, corpo); }],
    ['POST', '/api/fidelidade/campanhas/:n', 3, ({ p, corpo }) => fidelidade.salvarCampanha(p[0], corpo)],
    ['POST', '/api/fidelidade/campanhas/:n/situacao', 3, ({ p, corpo }) => { if (corpo.situacao === 'ligar') licenca.exigirModulo('fidelidade'); return fidelidade.situacao('campanhas', p[0], corpo.situacao); }],
    ['POST', '/api/fidelidade/cupons', 3, ({ corpo }) => { licenca.exigirModulo('fidelidade'); return fidelidade.salvarCupom(0, corpo); }],
    ['POST', '/api/fidelidade/cupons/:n', 3, ({ p, corpo }) => fidelidade.salvarCupom(p[0], corpo)],
    ['POST', '/api/fidelidade/cupons/:n/situacao', 3, ({ p, corpo }) => { if (corpo.situacao === 'ligar') licenca.exigirModulo('fidelidade'); return fidelidade.situacao('cupons', p[0], corpo.situacao); }],
    ['GET', '/api/fidelidade/sugestoes', 3, () => { const c = banco.config(); return { lista: fidelidade.sugestoes(), config: Object.fromEntries(['fid_vezes', 'fid_dias', 'fid_valor', 'fid_valor_sumido', 'fid_validade'].map((k) => [k, Number(c[k])])) }; }],
    ['POST', '/api/fidelidade/chamar/:n', 3, ({ p, corpo }) => fidelidade.chamar(p[0], corpo)],
    ['POST', '/api/fidelidade/agora-nao/:n', 3, ({ p }) => fidelidade.agoraNao(p[0])],
    ['POST', '/api/clientes/:n/ofertas', 2, ({ p, corpo }) => fidelidade.querOfertas(p[0], !!corpo.quer)],

    // Delivery
    ['GET', '/api/bairros', 2, () => banco.todos('SELECT id, nome, taxa, cidade, por_km FROM bairros WHERE ativo = 1 ORDER BY nome COLLATE NOCASE, cidade').map((b) => ({ ...b, rotulo: comCidade(b.nome, b.cidade) }))],
    // Digitou a rua: em que bairro ela fica? Junto vem a taxa, se o bairro já está cadastrado (id)
    ['GET', '/api/rua', 2, ({ busca }) => ruaNosBairros({ rua: busca.get('rua'), numero: busca.get('numero'), daqui: busca.get('daqui') === '1' })],
    // Quanto custa entregar num endereço que ainda está sendo digitado (bairro que cobra pela distância)
    ['GET', '/api/taxa', 2, ({ busca }) => {
      const b = banco.um('SELECT nome, cidade, taxa, por_km FROM bairros WHERE id = ? AND ativo = 1', inteiro(Number(busca.get('bairro')), 'bairro', 1)); exigir(b, 'Bairro não encontrado.', 404);
      return taxas.calcular({ rua: String(busca.get('rua') || '').slice(0, 120), numero: String(busca.get('numero') || '').slice(0, 20) }, b);
    }],
    ['GET', '/api/clientes', 2, ({ busca }) => {
      const q = String(busca.get('q') || '').trim(), num = q.replace(/\D/g, '');
      if (busca.get('telefone') === '1') { const c = comTelefone(Formatos.limpar('telefone', q)); return c ? cliente(c.id) : null; }
      // O LIKE do banco não ignora acento. Por isso a comparação é feita aqui: "joao" acha "João".
      const limpo = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const palavras = limpo(q).split(/\s+/), fones = /[a-z]/.test(limpo(q)) || !num ? [] : num.length > 9 ? Formatos.mesmos(Formatos.limpar('telefone', num)) : [num]; // com letras, não procura no telefone
      return banco.todos('SELECT id, nome, telefone FROM clientes')
        .filter((c) => fones.some((x) => c.telefone.includes(x)) || palavras.every((x) => limpo(c.nome).includes(x)))
        .sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR')).slice(0, 50)
        .map((c) => ({ ...c, endereco: banco.um("SELECT e.rua || ', ' || e.numero || ' - ' AS resumo, b.nome, b.cidade FROM enderecos e JOIN bairros b ON b.id = e.bairro_id WHERE e.cliente_id = ? AND e.ativo = 1 ORDER BY e.id LIMIT 1", c.id) })).map((c) => ({ ...c, endereco: c.endereco ? c.endereco.resumo + comCidade(c.endereco.nome, c.endereco.cidade) : '' }));
    }],
    ['GET', '/api/clientes/:n', 2, ({ p }) => cliente(p[0])],
    ['POST', '/api/clientes', 2, ({ corpo }) => banco.transacao(() => {
      const tel = telefoneCerto(corpo.telefone);
      exigir(!comTelefone(tel), 'Este telefone já tem cadastro.', 409);
      const id = banco.executar('INSERT INTO clientes (nome, telefone, criado_em) VALUES (?,?,?)', texto(corpo.nome, 'Nome', 80), tel, agora()).id;
      if (corpo.ofertas === true) fidelidade.querOfertas(id, true);
      if (corpo.endereco) salvarEndereco(id, corpo.endereco);
      return cliente(id);
    })],
    ['POST', '/api/clientes/:n', 2, ({ p, corpo }) => {
      const atual = cliente(p[0]), tel = telefoneCerto(corpo.telefone, atual), outro = tel !== atual.telefone && Formatos.mesmos(tel).some((x) => banco.um('SELECT 1 FROM clientes WHERE telefone = ? AND id <> ?', x, p[0]));
      exigir(!outro, 'Este telefone já é de outro cliente.', 409);
      banco.executar('UPDATE clientes SET nome = ?, telefone = ? WHERE id = ?', texto(corpo.nome, 'Nome', 80), tel, p[0]); return cliente(p[0]);
    }],
    ['POST', '/api/clientes/:n/enderecos', 2, ({ p, corpo }) => { cliente(p[0]); const endereco_id = salvarEndereco(p[0], corpo); return { ...cliente(p[0]), endereco_id }; }],
    ['DELETE', '/api/clientes/:n/enderecos/:n', 2, ({ p }) => { banco.executar('UPDATE enderecos SET ativo = 0 WHERE id = ? AND cliente_id = ?', p[1], p[0]); return cliente(p[0]); }],
    ['GET', '/api/clientes/:n/exportar', 3, ({ p }) => ({ ...cliente(p[0]), fidelidade: fidelidade.exportar(p[0]), whatsapp: whatsapp.exportar(p[0]), pedidos: banco.todos('SELECT id, numero, tipo, status, total, endereco, aberta_em FROM vendas WHERE cliente_id = ? ORDER BY id', p[0]) })],
    ['DELETE', '/api/clientes/:n', 3, ({ p, eu }) => { apagarCliente(p[0], eu); return { ok: true }; }],
    ['GET', '/api/entregas', 2, () => vendas.entregas().map((v) => ({ ...v, motoboy: entregador.deQuem(v.id), online: online.paraRestaurante(v), cozinha_pronta: cozinha.terminou(v.id) }))],
    ['POST', '/api/entregas/:n/recusar', 2, ({ p, corpo, eu }) => { online.recusar(p[0], corpo.motivo, eu); return { ok: true }; }],
    ['POST', '/api/entregas/:n', 2, async ({ p, corpo }) => {
      const antes = vendas.ler(p[0]);
      const canal = antes.canal && antes.entrega_status !== corpo.para;
      if (canal && antes.entrega_status === 'novo') await integracoes.informar(antes, corpo.para); // só aceita aqui se o aplicativo aceitou
      const v = vendas.andarEntrega(p[0], corpo.para);
      if (canal && antes.entrega_status !== 'novo') integracoes.informar(antes, corpo.para).catch((e) => console.error('Aviso ao aplicativo:', e.message));
      return v;
    }],

    // Painel da cozinha
    ['GET', '/api/cozinha', 0.5, ({ eu }) => { naCozinha(eu); return cozinha.lista(); }],
    ['POST', '/api/cozinha/limpar', 0.5, ({ corpo, eu }) => { naCozinha(eu); return cozinha.limpar(corpo.ids); }],
    ['POST', '/api/cozinha/:n', 0.5, ({ p, corpo, eu }) => { naCozinha(eu); return cozinha.andar(p[0], corpo.de, corpo.para); }],

    // Motoboy
    ['GET', '/api/motoboy', 0.5, ({ eu }) => { soMotoboy(eu); return { ...entregador.lista(eu), online: banco.config().endereco_online }; }],
    ['POST', '/api/motoboy/sair', 0.5, ({ corpo, eu }) => {
      soMotoboy(eu); licenca.exigirModulo('motoboy'); // só para sair com pedidos novos: o que já está na rua termina normalmente
      for (const v of entregador.sair(corpo, eu)) if (v.canal) integracoes.informar(v, 'rua').catch((e) => console.error('Aviso ao aplicativo:', e.message));
      return entregador.lista(eu);
    }],
    ['POST', '/api/motoboy/:n', 0.5, ({ p, corpo, eu }) => { soMotoboy(eu); return entregador.resultado(p[0], corpo, eu); }],
    // Mapa das entregas (gestor e admin)
    ['GET', '/api/mapa', 3, () => ({ ...mapa.situacao(), principal: principal(), estados: mapa.estados, restaurante: restaurante()?.precisao || '' })],
    ['GET', '/api/mapa/cidades/:t', 3, ({ p }) => mapa.cidades(p[0])],
    // Bairros das cidades com mapa, com a distância do restaurante e a ligação com os que já estão cadastrados
    ['GET', '/api/mapa/bairros', 3, () => {
      const { mapas, baixando, cidade, fila, erro } = mapa.situacao(), inicio = restaurante(), nosso = acharBairro();
      return { principal: principal(), baixando, cidade, fila, erro, estados: mapa.estados, restaurante: inicio?.precisao || '',
        // Distância de cada bairro cadastrado, até o meio dele: { id: km }. Quem não está no mapa fica de fora
        km: Object.fromEntries(!inicio ? [] : banco.todos('SELECT id, nome, cidade FROM bairros WHERE ativo = 1').map((b) => [b.id, mapa.localizar({ rua: '', bairro: b.nome, cidade: b.cidade || principal() })]).filter(([, lugar]) => lugar).map(([id, lugar]) => [id, taxas.emKm(inicio, lugar)])),
        mapas: mapas.map((m) => ({ uf: m.uf, codigo: m.codigo, cidade: m.cidade, rotulo: m.rotulo, antigo: m.antigo })),
        bairros: mapas.flatMap((m) => (mapa.bairros(m.rotulo) || []).map(({ lat, lng, ...b }) => ({ ...b, cidade: m.rotulo, id: nosso(b.chave, daqui(m.rotulo))?.id || null, km: inicio ? taxas.emKm(inicio, { lat, lng }) : null }))) };
    }],
    ['GET', '/api/mapa/ruas', 3, ({ busca }) => {
      const x = (k) => String(busca.get(k) || '').slice(0, 80);
      return (x('cidade') ? [x('cidade')] : mapa.situacao().mapas.map((m) => m.rotulo)).flatMap((cidade) => mapa.ruas({ cidade, bairro: x('bairro'), texto: x('q') }).map((r) => ({ ...r, cidade })));
    }],
    // Traz os bairros escolhidos de uma cidade, todos com a mesma taxa. Os que já existem não mudam.
    ['POST', '/api/mapa/bairros', 3, ({ corpo }) => {
      const taxa = inteiro(corpo.taxa, 'Taxa', 0, 10_000_000), rotulo = texto(corpo.cidade || principal(), 'Cidade', 80, false), lista = mapa.bairros(rotulo), cidade = daqui(rotulo);
      exigir(lista, 'Baixe o mapa da cidade primeiro.'); exigir(Array.isArray(corpo.bairros) && corpo.bairros.length, 'Escolha pelo menos um bairro.');
      return banco.transacao(() => {
        const nosso = acharBairro(), pedidos = new Set(corpo.bairros.map(String)), novos = lista.filter((b) => pedidos.has(b.chave) && !nosso(b.chave, cidade));
        for (const b of novos) banco.executar('INSERT INTO bairros (nome, taxa, cidade) VALUES (?,?,?)', b.nome.slice(0, 80), taxa, cidade);
        return { novos: novos.length };
      });
    }],
    // Diz em qual cidade o restaurante fica. Cada bairro continua na cidade em que estava.
    ['POST', '/api/mapa/principal', 3, ({ corpo }) => {
      const novo = mapa.situacao().mapas.find((m) => m.rotulo === corpo.cidade), antes = principal(); exigir(novo, 'Baixe o mapa desta cidade primeiro.');
      if (novo.rotulo === antes) return { ok: true };
      return banco.transacao(() => {
        for (const [tabela, quais] of [['bairros', '1 = 1'], ['vendas', "status = 'aberta' AND tipo = 'entrega'"]])
          banco.executar(`UPDATE ${tabela} SET cidade = CASE cidade WHEN '' THEN ? WHEN ? THEN '' ELSE cidade END WHERE ${quais}`, antes, novo.rotulo);
        banco.salvarConfig({ mapa_uf: novo.uf, mapa_cidade: novo.cidade }); return { ok: true };
      });
    }],
    // Tira uma cidade: o mapa sai, e os bairros dela também, menos os que têm cliente
    ['POST', '/api/mapa/tirar', 3, ({ corpo }) => {
      exigir(corpo.cidade !== principal(), 'Esta é a cidade do restaurante. Escolha outra como a do restaurante antes de tirar.');
      mapa.tirar(corpo.cidade);
      return { bairros: banco.executar('UPDATE bairros SET ativo = 0 WHERE ativo = 1 AND cidade = ? AND id NOT IN (SELECT bairro_id FROM enderecos WHERE ativo = 1)', corpo.cidade).linhas };
    }],
    // Muda várias taxas de uma vez: [{ id, taxa, por_km }]. O que não vier fica como estava
    ['POST', '/api/bairros/taxas', 3, ({ corpo }) => {
      exigir(Array.isArray(corpo.taxas) && corpo.taxas.length && corpo.taxas.length <= 5000, 'Nada para mudar.');
      return banco.transacao(() => {
        for (const t of corpo.taxas) {
          const id = inteiro(t?.id, 'bairro', 1), b = banco.um('SELECT taxa, por_km FROM bairros WHERE id = ? AND ativo = 1', id); exigir(b, 'Bairro não encontrado.', 404);
          const porKm = t.por_km === undefined ? b.por_km : simNao(t.por_km); if (porKm) temFaixas();
          banco.executar('UPDATE bairros SET taxa = ?, por_km = ? WHERE id = ?', t.taxa === undefined ? b.taxa : inteiro(t.taxa, 'Taxa', 0, 10_000_000), porKm, id);
        }
        return { ok: true };
      });
    }],
    ['POST', '/api/mapa/baixar', 3, ({ corpo }) => {
      const antes = mapa.situacao(), primeira = !antes.mapas.length && antes.baixando === null, { cidade, pronto } = mapa.baixar(corpo.uf, corpo.codigo);
      if (primeira) banco.salvarConfig({ mapa_uf: corpo.uf, mapa_cidade: cidade }); // a primeira é a do restaurante
      pronto.then(() => { if (!banco.db.isOpen) return; acertarPrincipal(); avisar(); }); return { cidade };
    }],

    // Caixa
    ['GET', '/api/caixa', 2, ({ eu }) => {
      const c = vendas.caixaAberto(); if (!c) return null;
      const cfg = banco.config();
      c.avisar = Number(cfg.avisar_retirada) > 0 && c.na_gaveta > Number(cfg.avisar_retirada);
      // Fechamento "às cegas": o atendente conta sem saber quanto deveria ter
      if (cfg.fechamento_cego === '1' && NIVEL[eu.papel] < 3) { c.na_gaveta = null; c.dinheiro = null; c.recebido = null; c.formas = c.formas.filter((f) => f.tipo !== 'dinheiro'); }
      return c;
    }],
    ['POST', '/api/caixa/abrir', 2, ({ corpo, eu }) => vendas.abrirCaixa(corpo.valor, eu)],
    ['POST', '/api/caixa/movimento', 2, ({ corpo, eu }) => { vendas.movimentar(corpo, eu); return { ok: true }; }],
    ['POST', '/api/caixa/fechar', 2, ({ corpo, eu }) => vendas.fecharCaixa(corpo.contado, eu)],
    // Matriz e filiais. O gestor da matriz vê todas; ligar e desligar lojas é do Admin
    ['GET', '/api/lojas', 3, ({ busca }) => lojas.ver(busca.get('de'), busca.get('ate'))],
    ['GET', '/api/lojas/ligacao', 4, () => lojas.situacao()],
    ['GET', '/api/lojas/:n', 3, ({ p, busca }) => lojas.verUma(p[0], busca.get('de'), busca.get('ate'))],
    ['POST', '/api/lojas', 4, ({ corpo, eu }) => { licenca.exigirModulo('loja'); const r = lojas.criar(corpo); vendas.anotar(eu, 'criou uma filial', corpo.nome); return r; }],
    ['POST', '/api/lojas/:n', 4, ({ p, corpo }) => lojas.mudar(p[0], corpo)],
    ['POST', '/api/lojas/:n/codigo', 4, ({ p, eu }) => { const r = lojas.novoCodigo(p[0]); vendas.anotar(eu, 'gerou código novo para uma filial', String(p[0])); return r; }],
    ['DELETE', '/api/lojas/:n', 4, ({ p, eu }) => { const r = lojas.tirar(p[0]); vendas.anotar(eu, 'tirou uma filial', String(p[0])); return r; }],
    ['POST', '/api/matriz', 4, async ({ corpo, eu }) => { const r = await lojas.ligar(corpo.codigo); vendas.anotar(eu, 'ligou esta loja na matriz'); return r; }],
    ['POST', '/api/matriz/agora', 4, () => lojas.sincronizar(true)],
    ['DELETE', '/api/matriz', 4, ({ eu }) => { lojas.desligar(); vendas.anotar(eu, 'desligou esta loja da matriz'); return { ok: true }; }],
    // Estas três são chamadas pelo programa da filial, que se identifica com a chave do código de ligação
    ['POST', '/api/filial/enviar', 0, ({ req, corpo }) => lojas.receber(req, corpo)],
    ['GET', '/api/filial/cardapio', 0, ({ req }) => lojas.entregarCardapio(req)],
    ['GET', '/api/filial/foto/:n', 0, ({ req, p }) => lojas.entregarFoto(req, p[0])],

    ['GET', '/api/relatorio', 3, ({ busca }) => vendas.relatorio(busca.get('de') || '', busca.get('ate') || '')],

    // Impressões
    ['GET', '/api/impressoes', 1, ({ eu }) => ({ erros: banco.um("SELECT COUNT(*) AS n FROM impressoes WHERE status = 'erro'").n,
      lista: NIVEL[eu.papel] < 2 ? [] : banco.todos('SELECT id, titulo, impressora, status, erro, em, conteudo FROM impressoes ORDER BY id DESC LIMIT 40').map((i) => ({ ...i, conteudo: JSON.parse(i.conteudo) })) })],
    // Comandas de pedido do cardápio online ou de aplicativo que não saíram na cozinha (o título é "Cozinha: Entrega 12")
    ['GET', '/api/impressoes/cozinha', 2, () => banco.todos(`SELECT i.id, i.titulo, i.impressora, i.erro FROM impressoes i JOIN vendas v ON v.id = i.venda_id WHERE i.status = 'erro' AND i.em > ?
      AND i.titulo NOT LIKE 'Conta:%' AND i.titulo NOT LIKE 'CANCELADO:%' AND v.status = 'aberta' AND v.entrega_status = 'cozinha' AND (v.canal <> '' OR v.origem = 'online') ORDER BY i.id`, agora(new Date(Date.now() - 3 * 3600e3)))],
    ['POST', '/api/impressoes/:n/de-novo', 2, ({ p }) => {
      const i = banco.um('SELECT * FROM impressoes WHERE id = ?', p[0]); exigir(i, 'Não encontrado.', 404);
      // Se a impressora foi trocada nos ajustes, usa a nova
      const cfg = banco.config(), setor = banco.um('SELECT impressora, largura FROM setores WHERE nome = ? AND ativo = 1', i.titulo.split(':')[0]) || (i.titulo.startsWith('CANCELADO') ? banco.um('SELECT impressora, largura FROM setores WHERE ativo = 1 ORDER BY id LIMIT 1') : null);
      const nova = i.titulo.startsWith('Conta:') ? { impressora: cfg.impressora_caixa, largura: Number(cfg.largura_papel) } : setor || i;
      exigir(nova.impressora, 'Escolha a impressora em Ajustes primeiro.');
      banco.executar("UPDATE impressoes SET status = 'pendente', erro = '', abrir_gaveta = 0, impressora = ?, largura = ? WHERE id = ?", nova.impressora, nova.largura, p[0]);
      impressao.processar(); return { ok: true };
    }],
    ['POST', '/api/impressoes/:n/visto', 2, ({ p }) => { banco.executar("UPDATE impressoes SET status = 'vista' WHERE id = ? AND status = 'erro'", p[0]); return { ok: true }; }],
    ['POST', '/api/modelos/:t/teste', 3, ({ p, corpo }) => { exigir(['balcao', 'cozinha', 'motoboy'].includes(p[0]) && Array.isArray(corpo.partes), 'Modelo inválido.'); return impressao.testeModelo(p[0], corpo.partes, { rodape_cupom: AJUSTES.rodape_cupom(corpo.rodape || ''), logo_papel: AJUSTES.logo_papel(corpo.logo || '') }); }],
    ['POST', '/api/impressoes/teste', 3, ({ corpo }) => { const i = impressoraValida(corpo.impressora); exigir(i, 'Escolha a impressora primeiro.'); impressao.teste(i, corpo.largura === 58 ? 58 : 80); return { ok: true }; }],

    // Ajustes (gestor e admin)
    ['GET', '/api/ajustes', 3, async ({ eu }) => {
      const c = banco.config(); for (const k of ['senha_copia', 'matriz_chave', 'online_icone', 'online_icone_mascara', 'online_icone_de', 'licenca', 'licenca_em', 'licenca_problema', 'licenca_servico']) delete c[k];
      const r = { config: c, tem_licenca: (({ ligado, teste }) => ligado || teste)(licenca.ver()), impressoras: (await sistema.impressoras?.()) || [] };
      for (const tab of Object.keys(CADASTROS)) r[tab] = banco.todos(`SELECT * FROM ${tab} WHERE ativo = 1 ORDER BY ${tab === 'categorias' ? 'ordem, id' : 'id'}`);
      if (eu.papel === 'admin') {
        r.funcionarios = banco.todos('SELECT id, nome, usuario, papel, trocar_pin FROM funcionarios WHERE ativo = 1 ORDER BY id');
        r.integracoes = integracoes.listar();
        r.notas = { guardadas: banco.um('SELECT COUNT(*) AS n FROM notas_fiscais').n, integrado: notas.integrado() };
        r.copia = { tem_senha: !!segredo('senha_copia'), pasta: copia?.pasta || '', no_programa: !!sistema.escolherPasta };
      }
      return r;
    }],
    ['POST', '/api/ajustes', 3, ({ corpo, eu }) => {
      const novos = {};
      for (const [k, v] of Object.entries(corpo)) {
        exigir(Object.hasOwn(AJUSTES, k), `Ajuste desconhecido: ${k}.`);
        exigir(eu.papel === 'admin' || !SO_ADMIN.includes(k), 'Só o Admin muda isto.', 403);
        novos[k] = AJUSTES[k](String(v));
      }
      if (novos.online_ligado === '1' && banco.config().online_ligado !== '1') licenca.exigirModulo('cardapio');
      if (novos.online_ligado === '1') exigir(lerSemana(novos.online_horarios ?? banco.config().online_horarios).some((d) => d.length), 'Preencha o horário de atendimento antes de ligar.');
      banco.transacao(() => { if (novos.tipo_loja && novos.tipo_loja !== 'filial') lojas.desligar(); banco.salvarConfig(novos); }); return { ok: true };
    }],
    ['POST', '/api/icone-online', 3, ({ corpo }) => {
      const png = (v) => { exigir(typeof v === 'string' && v.length < 460_000 && /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(v), 'Ícone inválido.'); return v.slice(22); };
      const novo = { online_icone: png(corpo.normal), online_icone_mascara: png(corpo.mascara), online_icone_de: marcaDoIcone(banco.config()) };
      // O logo mudou enquanto a tela desenhava: este já não serve, e a tela vai mandar outro
      if (corpo.marca === novo.online_icone_de) banco.salvarConfig(novo);
      return { ok: true };
    }],
    ['POST', '/api/cadastro/:t', 3, ({ p, corpo }) => gravar(p[0], null, corpo)],
    ['POST', '/api/cadastro/:t/:n', 3, ({ p, corpo }) => gravar(p[0], p[1], corpo)],
    ['DELETE', '/api/cadastro/:t/:n', 3, ({ p }) => {
      exigir(Object.hasOwn(CADASTROS, p[0]), 'Cadastro não encontrado.', 404); lojas.conferirDono(p[0], p[1], null);
      if (p[0] === 'categorias') exigir(!banco.um('SELECT 1 FROM produtos WHERE categoria_id = ? AND ativo = 1', p[1]), 'Esta categoria ainda tem produtos.');
      if (p[0] === 'produtos') banco.executar('DELETE FROM produto_fotos WHERE produto_id = ?', p[1]);
      if (p[0] === 'setores') { exigir(banco.um('SELECT COUNT(*) AS n FROM setores WHERE ativo = 1').n > 1, 'É preciso ter pelo menos um setor.'); banco.executar('UPDATE categorias SET setor_id = NULL WHERE setor_id = ?', p[1]); }
      if (p[0] === 'formas_pagamento') exigir(banco.um('SELECT COUNT(*) AS n FROM formas_pagamento WHERE ativo = 1').n > 1, 'É preciso ter pelo menos uma forma de pagamento.');
      if (p[0] === 'bairros') exigir(!banco.um('SELECT 1 FROM enderecos WHERE bairro_id = ? AND ativo = 1', p[1]), 'Há clientes com endereço neste bairro. Mude o nome ou a taxa em vez de apagar.');
      banco.executar(`UPDATE ${p[0]} SET ativo = 0 WHERE id = ?`, p[1]); return { ok: true };
    }],

    // Copiar o cardápio do iFood, da 99Food ou de uma planilha (servidor/copiar-cardapio.js): primeiro lê e mostra, depois grava o que foi marcado
    ['GET', '/api/copiar-cardapio', 3, () => integracoes.paraCopiar()],
    ['POST', '/api/copiar-cardapio/ler/:t', 3, ({ p, corpo, eu }) => copiador.ler(String(p[0]), corpo, eu)],
    ['POST', '/api/copiar-cardapio/:t', 3, ({ p, corpo, eu }) => copiador.copiar(String(p[0]), corpo, eu)],
    ['GET', '/api/copiar-cardapio/:t/foto/:n', 3, async ({ p, res, eu }) => { const f = await copiador.foto(String(p[0]), p[1], eu); res.writeHead(200, { 'Content-Type': f.tipo, 'Cache-Control': 'no-store' }); res.end(f.imagem); }],

    // Estoque
    ['GET', '/api/relatorio/estoque', 3, ({ busca }) => estoque.relatorio(busca.get('de') || '', busca.get('ate') || '')],
    ['GET', '/api/estoque', 3, () => estoque.listar()],
    ['POST', '/api/estoque/:n', 3, ({ p, corpo, eu }) => estoque.lancar(p[0], corpo, eu)],
    ['POST', '/api/estoque/:n/custo', 3, ({ p, corpo, eu }) => estoque.mudarCusto(p[0], corpo, eu)],

    // Só o Admin: usuários, aplicativos, cópia de segurança, sistema
    ['POST', '/api/usuarios', 4, async ({ corpo, eu }) => {
      const nome = texto(corpo.nome, 'Nome', 40); exigir(Object.hasOwn(NIVEL, corpo.papel), 'Escolha o tipo de usuário.');
      const escolhido = String(corpo.usuario ?? '').trim() ? Acesso.regraUsuario(corpo.usuario) : ''; // vazio = sai do nome
      if (corpo.papel === 'motoboy') licenca.exigirModulo('motoboy');
      if (!corpo.id) {
        const senha = Acesso.senhaProvisoria(), hash = await Acesso.hashSenha(senha);
        exigir(!escolhido || livre(escolhido), 'Este usuário já existe. Escolha outro.', 409);
        const usuario = escolhido || Acesso.usuarioLivre(nome, (u) => !livre(u));
        banco.executar('INSERT INTO funcionarios (nome, usuario, papel, pin_hash) VALUES (?,?,?,?)', nome, usuario, corpo.papel, hash); return { nome, usuario, senha };
      }
      const f = banco.um('SELECT * FROM funcionarios WHERE id = ? AND ativo = 1', inteiro(corpo.id, 'usuário', 1)); exigir(f, 'Usuário não encontrado.', 404);
      exigir(f.id !== eu.id || corpo.papel === 'admin', 'Você não pode tirar o seu próprio acesso de Admin.');
      const usuario = escolhido || f.usuario; exigir(livre(usuario, f.id), 'Este usuário já existe. Escolha outro.', 409);
      banco.executar('UPDATE funcionarios SET nome = ?, usuario = ?, papel = ? WHERE id = ?', nome, usuario, corpo.papel, f.id); return { nome, usuario };
    }],
    ['POST', '/api/usuarios/:n/nova-senha', 4, async ({ p, eu }) => {
      exigir(p[0] !== eu.id, 'Para mudar a sua senha, use o botão Minha senha.');
      const senha = Acesso.senhaProvisoria(), hash = await Acesso.hashSenha(senha);
      exigir(banco.executar('UPDATE funcionarios SET pin_hash = ?, trocar_pin = 1 WHERE id = ? AND ativo = 1', hash, p[0]).linhas, 'Usuário não encontrado.', 404);
      banco.executar('DELETE FROM sessoes WHERE funcionario_id = ?', p[0]);
      const { nome, usuario } = banco.um('SELECT nome, usuario FROM funcionarios WHERE id = ?', p[0]); return { nome, usuario, senha };
    }],
    ['DELETE', '/api/usuarios/:n', 4, ({ p, eu }) => { exigir(p[0] !== eu.id, 'Você não pode apagar o seu próprio usuário.'); banco.executar('UPDATE funcionarios SET ativo = 0 WHERE id = ?', p[0]); banco.executar('DELETE FROM sessoes WHERE funcionario_id = ?', p[0]); return { ok: true }; }],
    ['POST', '/api/integracoes/:t', 4, ({ p, corpo }) => { integracoes.salvar(p[0], corpo); return { ok: true }; }],
    ['POST', '/api/notas/:n/emitir', 4, ({ p }) => notas.emitir(p[0])],
    ['GET', '/api/licenca', 4, () => licenca.ver()],
    ['POST', '/api/licenca', 4, async ({ corpo, eu }) => { const r = await licenca.ativar(corpo.codigo); vendas.anotar(eu, 'ativou a licença'); return r; }],
    ['POST', '/api/licenca/teste', 4, ({ corpo }) => licenca.ligarTeste(corpo.ligacao)],
    ['POST', '/api/licenca/conferir', 4, () => licenca.conferir()],
    ['POST', '/api/copia', 4, () => { exigir(copia, 'Indisponível.'); return copia.fazer(); }],
    ['POST', '/api/copia/destino', 4, async ({ corpo }) => {
      const s = texto(corpo.senha, 'Senha da cópia', 100); exigir(s.length >= 8, 'A senha da cópia precisa ter pelo menos 8 letras ou números.');
      exigir(sistema.escolherPasta, 'Escolha a pasta no computador principal.'); const pasta = await sistema.escolherPasta(); exigir(pasta, 'Nenhuma pasta escolhida.');
      banco.salvarConfig({ pasta_copia: pasta, senha_copia: cofre.guardar(s) }); return copia.fazer();
    }],
    ['GET', '/api/celulares', 2, async () => {
      const lista = enderecosCelular(), online = banco.config().endereco_online;
      const qr = (endereco) => (endereco ? QRCode.toDataURL(`${endereco}/baixar`, { width: 320, margin: 2 }) : '');
      return { enderecos: lista, apk: temApk(), qr: await qr(lista[0]), online, qr_online: await qr(online) };
    }],
    // Usar pela internet: só liga depois de provar que o endereço chega neste computador
    ['POST', '/api/online', 4, async ({ corpo, eu }) => {
      const endereco = Acesso.enderecoOnline(corpo.endereco);
      const veio = await provaDe(endereco);
      exigir(veio !== provaPublica, 'Este é o endereço do cardápio online. Use outro endereço para o sistema do restaurante.');
      exigir(veio === prova, 'Este endereço ainda não chega neste computador. Confira se o túnel está ligado e apontando para http://localhost:' + servidor.address().port + '.');
      banco.salvarConfig({ endereco_online: endereco }); vendas.anotar(eu, 'ligou o uso pela internet', endereco); return { endereco };
    }],
    ['DELETE', '/api/online', 4, ({ eu, req }) => {
      exigir(!daInternet(req), 'Desligue pelo restaurante: por aqui você ficaria sem acesso na mesma hora.');
      banco.salvarConfig({ endereco_online: '' }); vendas.anotar(eu, 'desligou o uso pela internet'); return { ok: true };
    }],
    // Cardápio online: situação, pausa e o endereço que os clientes usam
    ['GET', '/api/cardapio-online', 2, async () => {
      const c = banco.config(), { ligado, pausado, aberto, fecha, abre } = online.estado(c), endereco = c.online_endereco, rede = enderecosClientes();
      return { rede, qr_rede: rede[0] ? await QRCode.toDataURL(rede[0], { width: 320, margin: 2 }) : '', ligado, pausado, aberto, fecha, abre, endereco, porta: publico.porta(), problema: publico.problema(), horarios: resumo(lerSemana(c.online_horarios)), qr: endereco ? await QRCode.toDataURL(endereco, { width: 480, margin: 2 }) : '',
        qr_cartaz: endereco ? 'data:image/svg+xml;base64,' + Buffer.from(await QRCode.toString(endereco, { type: 'svg', margin: 0 })).toString('base64') : '' }; // desenho que não perde a qualidade em folha grande
    }],
    ['POST', '/api/cardapio-online/pausar', 2, ({ corpo, eu }) => { online.pausar(!!corpo.pausar); vendas.anotar(eu, corpo.pausar ? 'pausou o cardápio online' : 'voltou a receber pedidos online'); return { ok: true }; }],
    ['POST', '/api/cardapio-online/imprimir', 3, ({ corpo }) => { const e = banco.config().online_endereco; exigir(e, 'Ligue o endereço primeiro.'); impressao.cartaz(e, texto(corpo.chamada, 'Chamada do cartaz', 60, false)); return { ok: true }; }],
    // O cardápio de agora em PDF, para mandar no WhatsApp. Funciona mesmo com o cardápio online desligado
    ['GET', '/api/cardapio-online/pdf', 2, async ({ res }) => {
      const pdf = await fazerCardapio(); res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Length': pdf.length, 'Cache-Control': 'no-store', 'Content-Disposition': 'attachment; filename="cardapio.pdf"' }); res.end(pdf);
    }],
    // WhatsApp: conectar o número e marcar as ofertas
    ['GET', '/api/whatsapp', 3, async () => { const { codigo, ...v } = whatsapp.ver(); return { ...v, qr: codigo ? await QRCode.toDataURL(codigo, { width: 480, margin: 2 }) : '' }; }],
    ['POST', '/api/whatsapp/ligar', 3, ({ corpo, eu }) => { exigir(corpo.ciente === true, 'Marque que entendeu o aviso.'); const r = whatsapp.ligar(); vendas.anotar(eu, 'ligou o WhatsApp'); return r; }],
    ['POST', '/api/whatsapp/sair', 3, async ({ eu }) => { const r = await whatsapp.sair(); vendas.anotar(eu, 'desconectou o WhatsApp'); return r; }],
    ['POST', '/api/whatsapp/teste', 3, ({ corpo }) => whatsapp.testar(corpo)],
    ['POST', '/api/whatsapp/envios', 3, ({ corpo, eu }) => { const r = whatsapp.salvar(0, corpo, eu); vendas.anotar(eu, 'marcou um envio no WhatsApp'); return r; }],
    ['POST', '/api/whatsapp/envios/:n', 3, ({ p, corpo, eu }) => whatsapp.salvar(p[0], corpo, eu)],
    ['POST', '/api/whatsapp/envios/:n/situacao', 3, ({ p, corpo }) => whatsapp.mudarSituacao(p[0], corpo.situacao)],
    ['GET', '/api/cardapio-online/reserva', 3, () => { const c = banco.config(); return { codigo: codigoReserva({ nome: c.nome_restaurante, cor: c.cor, whatsapp: c.online_whatsapp, horarios: resumo(lerSemana(c.online_horarios)) }) }; }],
    ['POST', '/api/cardapio-online/endereco', 4, async ({ corpo, eu }) => {
      const endereco = Acesso.enderecoOnline(corpo.endereco), veio = await provaDe(endereco);
      exigir(veio !== prova, `Este endereço está levando para as telas internas do restaurante. No Cloudflare, mude o serviço dele para http://localhost:${publico.porta()}.`);
      exigir(veio === provaPublica, `Este endereço ainda não chega no cardápio online. Confira se o túnel está ligado e apontando para http://localhost:${publico.porta()}.`);
      banco.salvarConfig({ online_endereco: endereco }); vendas.anotar(eu, 'ligou o endereço do cardápio online', endereco); return { endereco };
    }],
    ['DELETE', '/api/cardapio-online/endereco', 4, ({ eu }) => { banco.salvarConfig({ online_endereco: '' }); vendas.anotar(eu, 'desligou o endereço do cardápio online'); return { ok: true }; }],
    ['POST', '/api/celulares/liberar', 4, async () => { exigir(sistema.liberarFirewall, 'Só funciona no Windows.'); await sistema.liberarFirewall(porta); return { ok: true }; }],
    ['GET', '/api/atualizacao', 4, () => sistema.atualizacao?.() || { texto: 'A atualização só funciona no programa instalado.' }],
    ['POST', '/api/atualizacao/instalar', 2, ({ req }) => { exigir(local(req) && sistema.instalarAtualizacao, 'Instale pelo computador principal.', 403); setTimeout(sistema.instalarAtualizacao, 800); return { ok: true }; }],
    ['POST', '/api/atualizacao', 4, async () => { exigir(sistema.procurarAtualizacao, 'A atualização só funciona no programa instalado.'); await sistema.procurarAtualizacao(); return { ok: true }; }],
  ].map(([metodo, rota, nivel, fn]) => ({ metodo, nivel, fn, re: new RegExp('^' + rota.replace(/:n/g, '(\\d{1,12})').replace(/:t/g, '([\\w]+)') + '$') }));

  const podeTerminal = (req) => exigir(local(req) && banco.config().configurado !== '1' && sistema.virarTerminal, 'Só dá para fazer isto antes de configurar.', 403);
  const temFaixas = () => exigir(banco.config().taxa_km, 'Coloque primeiro as faixas de km.');
  function gravar(tabela, id, d) {
    exigir(Object.hasOwn(CADASTROS, tabela), 'Cadastro não encontrado.', 404);
    lojas.conferirDono(tabela, id, d);
    const regras = CADASTROS[tabela], cols = Object.keys(regras).filter((k) => (id ? d[k] !== undefined : d[k] !== undefined || k === 'nome'));
    const vals = cols.map((k) => regras[k](d[k]));
    if (tabela === 'bairros' && d.por_km) temFaixas();
    if (d.categoria_id) exigir(banco.um('SELECT 1 FROM categorias WHERE id = ? AND ativo = 1', d.categoria_id), 'Escolha a categoria.');
    if (d.setor_id) exigir(banco.um('SELECT 1 FROM setores WHERE id = ? AND ativo = 1', d.setor_id), 'Escolha o setor.');
    if (d.produto_id) { const dono = banco.um('SELECT categoria_id FROM produtos WHERE id = ? AND ativo = 1', d.produto_id); exigir(dono, 'Produto não encontrado.'); d.categoria_id ??= dono.categoria_id; if (!cols.includes('categoria_id')) { cols.push('categoria_id'); vals.push(d.categoria_id); } }
    if (tabela === 'categorias' && !id && d.destacar === undefined && pareceBebida(d.nome)) { cols.push('destacar'); vals.push(1); }
    if (!id) {
      if (tabela === 'produtos' || tabela === 'opcoes') exigir(d.categoria_id, 'Escolha a categoria.');
      if (tabela === 'produtos') exigir(d.preco !== undefined, 'Preencha: Preço.');
      if (tabela === 'bairros') exigir(d.taxa !== undefined, 'Preencha: Taxa.');
      if (tabela === 'formas_pagamento') exigir(d.tipo, 'Escolha o tipo.');
      return { id: banco.executar(`INSERT INTO ${tabela} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`, ...vals).id };
    }
    exigir(cols.length, 'Nada para mudar.');
    const r = banco.executar(`UPDATE ${tabela} SET ${cols.map((c) => c + ' = ?').join(', ')} WHERE id = ? AND ativo = 1`, ...vals, id);
    exigir(r.linhas, 'Cadastro não encontrado.', 404); return { id };
  }

  // Secure = o navegador só manda por HTTPS. Na rede do restaurante é HTTP, então lá não dá para usar.
  const porCookie = (req, res, token, dias = 30) => res.setHeader('Set-Cookie', `sessao=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${dias * 86400}${daInternet(req) ? '; Secure' : ''}`);

  function arquivo(req, res, caminho) {
    const alvo = path.normalize(path.join(TELAS, decodeURIComponent(caminho === '/' ? '/index.html' : caminho === '/baixar' ? '/baixar.html' : caminho)));
    if (!alvo.startsWith(TELAS + path.sep) || !fs.existsSync(alvo) || !fs.statSync(alvo).isFile()) { res.writeHead(404); return res.end('Não encontrado'); }
    const total = fs.statSync(alvo).size, cabeca = { 'Content-Type': TIPOS[path.extname(alvo)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'Accept-Ranges': 'bytes' };
    // O navegador pede o vídeo em pedaços ("bytes=1000-"), para poder pular de uma parte para outra
    const pedaco = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || ''), de = Number(pedaco?.[1] || 0), ate = Math.min(pedaco?.[2] ? Number(pedaco[2]) : total - 1, total - 1);
    if (pedaco && de > ate) { res.writeHead(416, { 'Content-Range': `bytes */${total}` }); return res.end(); }
    if (pedaco) res.writeHead(206, { ...cabeca, 'Content-Length': ate - de + 1, 'Content-Range': `bytes ${de}-${ate}/${total}` });
    else res.writeHead(200, { ...cabeca, 'Content-Length': total });
    fs.createReadStream(alvo, pedaco ? { start: de, end: ate } : {}).pipe(res);
  }

  let ultimoUso = Date.now(); // último pedido que mudou algo, para saber se o restaurante está parado
  // Parado = caixa fechado, nenhuma conta ou entrega aberta e ninguém mexendo há alguns minutos
  const parado = (minutos) => Date.now() - ultimoUso > minutos * 60_000 && !vendas.caixaAberto() && !banco.um("SELECT 1 FROM vendas WHERE status = 'aberta'");

  const servidor = http.createServer(async (req, res) => {
    // Proteções do navegador: nada de fora roda dentro das nossas telas
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer');
    const responder = (status, dados) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(dados)); };
    try {
      const url = new URL(req.url, 'http://local');
      if (daInternet(req)) {
        res.setHeader('Strict-Transport-Security', 'max-age=31536000'); // da próxima vez o navegador já usa HTTPS
        exigir(url.pathname === '/api/prova' || banco.config().endereco_online, 'O uso pela internet está desligado neste restaurante.', 403);
      }
      if (url.pathname === '/app.webmanifest') { // "ficha" que o celular lê para criar o ícone
        const c = banco.config();
        res.writeHead(200, { 'Content-Type': TIPOS['.webmanifest'], 'Cache-Control': 'no-cache' });
        return res.end(JSON.stringify({ name: c.nome_programa, short_name: c.nome_programa, lang: 'pt-BR', start_url: '/', display: 'standalone', background_color: '#F6F4EE', theme_color: c.cor,
          icons: [{ src: '/icones/192.png', sizes: '192x192', type: 'image/png' }, { src: '/icones/512.png', sizes: '512x512', type: 'image/png' }, { src: '/icones/mascara.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] }));
      }
      if (!url.pathname.startsWith('/api/')) { exigir(req.method === 'GET', 'Não permitido.', 405); return arquivo(req, res, url.pathname); }
      const eu = quem(req);
      if (url.pathname === '/api/eventos') {
        exigir(eu, 'Entre de novo.', 401);
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' }); res.write(VIVO);
        ouvintes.add(res); req.on('close', () => ouvintes.delete(res)); return;
      }
      for (const r of ROTAS) {
        const m = r.metodo === req.method && r.re.exec(url.pathname);
        if (!m) continue;
        if (r.nivel) {
          exigir(eu, 'Entre de novo.', 401);
          // 511 e não 403: assim o celular do motoboy guarda o que marcou na rua e manda depois de criar a senha
          exigir(!eu.trocar_pin || url.pathname === '/api/minha-senha', 'Crie a sua senha primeiro.', 511);
          exigir(NIVEL[eu.papel] >= r.nivel, 'Você não tem permissão para isto.', 403);
        }
        // Só aceitamos JSON: impede que outro site mande formulários escondidos
        if (req.method === 'POST') exigir((req.headers['content-type'] || '').startsWith('application/json'), 'Formato inválido.', 415);
        const corpo = req.method === 'POST' ? await lerCorpo(req) : {};
        const p = m.slice(1).map((x) => (/^\d+$/.test(x) ? Number(x) : x));
        const dados = await r.fn({ corpo, p, eu, req, res, busca: url.searchParams });
        if (!res.writableEnded) responder(200, dados ?? null); // a foto já respondeu sozinha
        if (req.method !== 'GET' && !url.pathname.startsWith('/api/filial/')) { // o envio das filiais não é ninguém mexendo aqui
          ultimoUso = Date.now(); avisar(url.pathname === '/api/ajustes' || url.pathname.startsWith('/api/fidelidade/') ? 'inicio' : 'mudou'); }
        return;
      }
      throw new Aviso('Não encontrado.', 404);
    } catch (e) {
      if (!(e instanceof Aviso)) console.error(e);
      if (!res.headersSent) responder(e instanceof Aviso ? e.status : 500, { erro: e instanceof Aviso ? e.message : 'Algo deu errado. Tente de novo.' });
    }
  });

  return {
    banco, vendas, licenca, online, whatsapp, publico, impressao, integracoes, notas, mapa, lojas, servidor, parado, avisar,
    ouvir: async () => {
      const p = await new Promise((ok, falhou) => { servidor.once('error', falhou); servidor.listen(porta, '0.0.0.0', () => { setImmediate(impressao.processar); ok(servidor.address().port); }); });
      await publico.ouvir(porta ? porta + 1 : 0); // a porta dos clientes é a seguinte: 8091
      return p;
    },
    fechar: () => publico.fechar().then(() => new Promise((ok) => {
      clearInterval(batida); clearInterval(relogio); integracoes.parar(); whatsapp.parar(); lojas.parar(); online.avisos.parar();
      for (const r of ouvintes) r.end();
      servidor.close(() => { mapa.fechar(); banco.fechar(); ok(); }); servidor.closeAllConnections();
    })),
  };
}

module.exports = { criarServidor };
