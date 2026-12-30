// =====================================================================
// BANCO DE DADOS
// Usa SQLite: o banco inteiro é UM arquivo que fica junto com o programa.
// Não precisa instalar nada. Todo valor em dinheiro é guardado em CENTAVOS
// (número inteiro), para nunca dar erro de arredondamento.
// =====================================================================
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');
const { usuarioLivre } = require('./acesso');
const { pareceBebida } = require('./destaque');
const MARCA = require('../marca.json'); // nome e cor do programa, num lugar só

// Cada item desta lista é uma "migração": um passo que evolui o banco.
// Para mudar o banco no futuro, ACRESCENTE um item no fim. Nunca edite os antigos,
// porque eles já rodaram nos computadores dos clientes.
// Um passo é um texto SQL ou, quando precisa de cálculo, uma função que recebe o banco.
const MIGRACOES = [
  `
  -- Configurações gerais (nome, cor, quantidade de mesas...)
  CREATE TABLE config (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);

  -- Pessoas que usam o sistema. O PIN nunca é guardado, só o "hash" dele.
  CREATE TABLE funcionarios (
    id INTEGER PRIMARY KEY, nome TEXT NOT NULL,
    papel TEXT NOT NULL CHECK (papel IN ('admin','gestor','atendente','garcom')),
    pin_hash TEXT NOT NULL,
    trocar_pin INTEGER NOT NULL DEFAULT 1, -- 1 = precisa criar a própria senha ao entrar
    ativo INTEGER NOT NULL DEFAULT 1);
  -- Quem aceitou os termos de uso, qual versão e quando
  CREATE TABLE aceites (id INTEGER PRIMARY KEY, versao TEXT NOT NULL, funcionario_id INTEGER NOT NULL REFERENCES funcionarios(id), em TEXT NOT NULL);
  CREATE TABLE sessoes (
    token_hash TEXT PRIMARY KEY, funcionario_id INTEGER NOT NULL REFERENCES funcionarios(id),
    criada_em TEXT NOT NULL);

  -- Setor é o lugar que prepara o pedido (Cozinha, Bar). Cada um tem sua impressora.
  CREATE TABLE setores (
    id INTEGER PRIMARY KEY, nome TEXT NOT NULL, impressora TEXT NOT NULL DEFAULT '',
    largura INTEGER NOT NULL DEFAULT 80, ativo INTEGER NOT NULL DEFAULT 1);

  -- Cardápio
  CREATE TABLE categorias (
    id INTEGER PRIMARY KEY, nome TEXT NOT NULL, setor_id INTEGER REFERENCES setores(id),
    ordem INTEGER NOT NULL DEFAULT 0, ativo INTEGER NOT NULL DEFAULT 1);
  CREATE TABLE produtos (
    id INTEGER PRIMARY KEY, categoria_id INTEGER NOT NULL REFERENCES categorias(id),
    nome TEXT NOT NULL, preco INTEGER NOT NULL CHECK (preco >= 0),
    codigo TEXT NOT NULL DEFAULT '', -- mesmo código usado no iFood/99 para reconhecer o produto
    disponivel INTEGER NOT NULL DEFAULT 1, ativo INTEGER NOT NULL DEFAULT 1,
    controla_estoque INTEGER NOT NULL DEFAULT 0, estoque INTEGER NOT NULL DEFAULT 0, estoque_minimo INTEGER NOT NULL DEFAULT 0,
    -- Campos da nota fiscal (podem ficar vazios enquanto não houver integração)
    ncm TEXT NOT NULL DEFAULT '', cest TEXT NOT NULL DEFAULT '', cfop TEXT NOT NULL DEFAULT '',
    csosn_cst TEXT NOT NULL DEFAULT '', origem TEXT NOT NULL DEFAULT '0',
    unidade TEXT NOT NULL DEFAULT 'UN', cst_ibscbs TEXT NOT NULL DEFAULT '',
    cclasstrib TEXT NOT NULL DEFAULT '');
  -- Opções de cada categoria: "Sem cebola" (R$ 0,00), "Bacon extra" (R$ 5,00)
  CREATE TABLE opcoes (
    id INTEGER PRIMARY KEY, categoria_id INTEGER NOT NULL REFERENCES categorias(id),
    nome TEXT NOT NULL, preco INTEGER NOT NULL DEFAULT 0 CHECK (preco >= 0),
    ativo INTEGER NOT NULL DEFAULT 1);

  -- Delivery
  CREATE TABLE bairros (
    id INTEGER PRIMARY KEY, nome TEXT NOT NULL, taxa INTEGER NOT NULL CHECK (taxa >= 0),
    ativo INTEGER NOT NULL DEFAULT 1);
  CREATE TABLE clientes (
    id INTEGER PRIMARY KEY, nome TEXT NOT NULL, telefone TEXT NOT NULL UNIQUE,
    criado_em TEXT NOT NULL);
  CREATE TABLE enderecos (
    id INTEGER PRIMARY KEY, cliente_id INTEGER NOT NULL REFERENCES clientes(id),
    apelido TEXT NOT NULL, rua TEXT NOT NULL, numero TEXT NOT NULL,
    bairro_id INTEGER NOT NULL REFERENCES bairros(id),
    complemento TEXT NOT NULL DEFAULT '', referencia TEXT NOT NULL DEFAULT '',
    ativo INTEGER NOT NULL DEFAULT 1);

  -- Dinheiro
  CREATE TABLE formas_pagamento (
    id INTEGER PRIMARY KEY, nome TEXT NOT NULL,
    tipo TEXT NOT NULL CHECK (tipo IN ('dinheiro','pix','debito','credito','outro')),
    ativo INTEGER NOT NULL DEFAULT 1);
  CREATE TABLE caixas (
    id INTEGER PRIMARY KEY, aberto_em TEXT NOT NULL, aberto_por INTEGER NOT NULL REFERENCES funcionarios(id),
    valor_inicial INTEGER NOT NULL CHECK (valor_inicial >= 0),
    fechado_em TEXT, fechado_por INTEGER REFERENCES funcionarios(id),
    esperado INTEGER, contado INTEGER);
  CREATE UNIQUE INDEX um_caixa_aberto ON caixas ((1)) WHERE fechado_em IS NULL;
  CREATE TABLE caixa_movimentos (
    id INTEGER PRIMARY KEY, caixa_id INTEGER NOT NULL REFERENCES caixas(id),
    tipo TEXT NOT NULL CHECK (tipo IN ('retirada','reforco')),
    valor INTEGER NOT NULL CHECK (valor > 0), motivo TEXT NOT NULL, chave TEXT UNIQUE,
    funcionario_id INTEGER NOT NULL REFERENCES funcionarios(id), em TEXT NOT NULL);

  -- Vendas: conta de mesa, balcão, entrega ou retirada
  CREATE TABLE vendas (
    id INTEGER PRIMARY KEY, chave TEXT UNIQUE,
    tipo TEXT NOT NULL CHECK (tipo IN ('mesa','balcao','entrega','retirada')),
    status TEXT NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta','paga','cancelada')),
    mesa INTEGER, quer_conta INTEGER NOT NULL DEFAULT 0,
    cliente_id INTEGER REFERENCES clientes(id), endereco TEXT NOT NULL DEFAULT '', bairro TEXT NOT NULL DEFAULT '',
    taxa_entrega INTEGER NOT NULL DEFAULT 0, entrega_status TEXT,
    pagamento_previsto TEXT NOT NULL DEFAULT '', troco_para INTEGER NOT NULL DEFAULT 0,
    servico_pct INTEGER NOT NULL DEFAULT 0, desconto INTEGER NOT NULL DEFAULT 0,
    -- Pedidos que chegam de aplicativos (iFood, 99Food)
    canal TEXT NOT NULL DEFAULT '', externo_id TEXT, externo_numero TEXT NOT NULL DEFAULT '',
    pago_online INTEGER NOT NULL DEFAULT 0, ajuste_canal INTEGER NOT NULL DEFAULT 0,
    cliente_nome TEXT NOT NULL DEFAULT '', cliente_telefone TEXT NOT NULL DEFAULT '',
    cpf_nota TEXT NOT NULL DEFAULT '', total INTEGER NOT NULL DEFAULT 0,
    funcionario_id INTEGER NOT NULL REFERENCES funcionarios(id),
    aberta_em TEXT NOT NULL, encerrada_em TEXT, motivo_cancelamento TEXT);
  CREATE UNIQUE INDEX uma_conta_por_mesa ON vendas (mesa) WHERE status = 'aberta' AND tipo = 'mesa';
  CREATE UNIQUE INDEX pedido_externo ON vendas (canal, externo_id) WHERE externo_id IS NOT NULL;
  CREATE INDEX vendas_status ON vendas (status, tipo);
  -- Envio é cada "Enviar para a cozinha". A chave impede pedido repetido se o Wi-Fi falhar.
  CREATE TABLE envios (
    id INTEGER PRIMARY KEY, chave TEXT NOT NULL UNIQUE, venda_id INTEGER NOT NULL REFERENCES vendas(id),
    recado TEXT NOT NULL DEFAULT '', funcionario_id INTEGER NOT NULL REFERENCES funcionarios(id), em TEXT NOT NULL);
  CREATE TABLE venda_itens (
    id INTEGER PRIMARY KEY, venda_id INTEGER NOT NULL REFERENCES vendas(id), envio_id INTEGER NOT NULL REFERENCES envios(id),
    produto_id INTEGER REFERENCES produtos(id), nome TEXT NOT NULL,
    preco INTEGER NOT NULL, qtd INTEGER NOT NULL CHECK (qtd > 0), detalhes TEXT NOT NULL DEFAULT '',
    cancelado_em TEXT, cancelado_por INTEGER REFERENCES funcionarios(id), motivo TEXT);
  CREATE INDEX itens_venda ON venda_itens (venda_id);
  -- Entrou, saiu ou foi contado: a história de cada produto no estoque
  CREATE TABLE estoque_movimentos (
    id INTEGER PRIMARY KEY, produto_id INTEGER NOT NULL REFERENCES produtos(id),
    tipo TEXT NOT NULL CHECK (tipo IN ('entrada','perda','contagem','venda','devolucao')),
    qtd INTEGER NOT NULL, saldo INTEGER NOT NULL, motivo TEXT NOT NULL DEFAULT '', chave TEXT UNIQUE,
    item_id INTEGER REFERENCES venda_itens(id), funcionario_id INTEGER REFERENCES funcionarios(id), em TEXT NOT NULL);
  CREATE INDEX estoque_item ON estoque_movimentos (item_id);
  CREATE TABLE pagamentos (
    id INTEGER PRIMARY KEY, chave TEXT NOT NULL UNIQUE, venda_id INTEGER NOT NULL REFERENCES vendas(id),
    caixa_id INTEGER NOT NULL REFERENCES caixas(id), forma_id INTEGER NOT NULL REFERENCES formas_pagamento(id),
    valor INTEGER NOT NULL CHECK (valor > 0), troco INTEGER NOT NULL DEFAULT 0,
    funcionario_id INTEGER NOT NULL REFERENCES funcionarios(id), em TEXT NOT NULL, estornado_em TEXT);
  CREATE INDEX pagamentos_venda ON pagamentos (venda_id);

  -- Fila da impressora: nada se perde se faltar papel, dá para imprimir de novo
  CREATE TABLE impressoes (
    id INTEGER PRIMARY KEY, titulo TEXT NOT NULL, impressora TEXT NOT NULL, largura INTEGER NOT NULL DEFAULT 80,
    abrir_gaveta INTEGER NOT NULL DEFAULT 0, conteudo TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','impressa','erro','vista')),
    erro TEXT NOT NULL DEFAULT '', em TEXT NOT NULL);

  -- Nota fiscal: guarda os dados prontos de cada venda. Nada é transmitido ainda.
  CREATE TABLE notas_fiscais (
    id INTEGER PRIMARY KEY, venda_id INTEGER NOT NULL UNIQUE REFERENCES vendas(id),
    status TEXT NOT NULL DEFAULT 'preparada'
      CHECK (status IN ('preparada','enviando','autorizada','rejeitada','cancelada')),
    dados TEXT NOT NULL, serie TEXT, numero INTEGER, chave_acesso TEXT, protocolo TEXT, xml TEXT,
    erro TEXT NOT NULL DEFAULT '', em TEXT NOT NULL);

  -- Integrações com aplicativos. As senhas ficam cifradas pelo Windows.
  CREATE TABLE integracoes (
    canal TEXT PRIMARY KEY, ativo INTEGER NOT NULL DEFAULT 0, credenciais TEXT NOT NULL DEFAULT '',
    situacao TEXT NOT NULL DEFAULT '', em TEXT);

  -- Registro de ações importantes: quem cancelou, quem deu desconto...
  CREATE TABLE registro (
    id INTEGER PRIMARY KEY, em TEXT NOT NULL, funcionario_id INTEGER, acao TEXT NOT NULL, detalhe TEXT NOT NULL DEFAULT '');
  `,
  // Versão 0.2: opção que vale só para um produto, e foto do produto
  `
  -- produto_id vazio = a opção vale para a categoria inteira
  ALTER TABLE opcoes ADD COLUMN produto_id INTEGER REFERENCES produtos(id);
  -- "foto" guarda só um código que muda quando a imagem muda. A imagem fica em outra tabela,
  -- para a lista de produtos continuar leve.
  ALTER TABLE produtos ADD COLUMN foto TEXT NOT NULL DEFAULT '';
  CREATE TABLE produto_fotos (produto_id INTEGER PRIMARY KEY REFERENCES produtos(id), tipo TEXT NOT NULL, imagem BLOB NOT NULL);
  `,
  // Versão 0.2: motoboy
  `
  -- Novo tipo de usuário: motoboy. O SQLite não muda uma regra CHECK: é preciso refazer a tabela.
  CREATE TABLE funcionarios_novo (
    id INTEGER PRIMARY KEY, nome TEXT NOT NULL,
    papel TEXT NOT NULL CHECK (papel IN ('admin','gestor','atendente','garcom','motoboy')),
    pin_hash TEXT NOT NULL, trocar_pin INTEGER NOT NULL DEFAULT 1, ativo INTEGER NOT NULL DEFAULT 1);
  INSERT INTO funcionarios_novo (id, nome, papel, pin_hash, trocar_pin, ativo) SELECT id, nome, papel, pin_hash, trocar_pin, ativo FROM funcionarios;
  DROP TABLE funcionarios;
  ALTER TABLE funcionarios_novo RENAME TO funcionarios;

  -- Com qual motoboy está cada entrega e o que aconteceu na porta do cliente
  CREATE TABLE entregas_motoboy (
    venda_id INTEGER PRIMARY KEY REFERENCES vendas(id), funcionario_id INTEGER NOT NULL REFERENCES funcionarios(id),
    ordem INTEGER NOT NULL DEFAULT 0, saiu_em TEXT NOT NULL,
    resultado TEXT NOT NULL DEFAULT '' CHECK (resultado IN ('','entregue','voltou')), resultado_em TEXT,
    forma_id INTEGER REFERENCES formas_pagamento(id), motivo TEXT NOT NULL DEFAULT '');
  CREATE INDEX entregas_do_motoboy ON entregas_motoboy (funcionario_id, resultado);
  `,
  // Versão 0.4: a hora em que o motoboy chegou no cliente
  'ALTER TABLE entregas_motoboy ADD COLUMN chegou_em TEXT',
  // Versão 0.5: entrar com usuário e senha. Ninguém perde o acesso: o usuário sai do nome da pessoa,
  // a senha antiga ainda serve para entrar e, logo depois, cada um cria a senha nova.
  (db) => {
    db.exec("ALTER TABLE funcionarios ADD COLUMN usuario TEXT NOT NULL DEFAULT ''");
    const usados = new Set(), gravar = db.prepare('UPDATE funcionarios SET usuario = ?, trocar_pin = 1 WHERE id = ?');
    for (const f of db.prepare('SELECT id, nome FROM funcionarios WHERE ativo = 1 ORDER BY id').all()) {
      const u = usuarioLivre(f.nome, (x) => usados.has(x)); usados.add(u); gravar.run(u, f.id);
    }
    db.exec('CREATE UNIQUE INDEX usuario_unico ON funcionarios (usuario) WHERE ativo = 1');
  },
  // Versão 0.6: mesas encostadas uma na outra, com uma conta só. Quando a conta é paga, elas ficam livres sozinhas
  'CREATE TABLE mesas_juntas (mesa INTEGER PRIMARY KEY, venda_id INTEGER NOT NULL REFERENCES vendas(id))',
  // Versão 0.6.1: bairros de outras cidades. Vazio = a cidade do restaurante; senão, 'Canoas - RS'
  "ALTER TABLE bairros ADD COLUMN cidade TEXT NOT NULL DEFAULT ''; ALTER TABLE vendas ADD COLUMN cidade TEXT NOT NULL DEFAULT ''",
  // Versão 0.7: fidelidade e cupons (as regras estão em servidor/fidelidade.js)
  `
  -- "A cada N pedidos, o cliente ganha tal prêmio"
  CREATE TABLE campanhas (
    id INTEGER PRIMARY KEY, pedidos INTEGER NOT NULL,
    premio TEXT NOT NULL CHECK (premio IN ('reais','pct','entrega','produto')),
    valor INTEGER NOT NULL DEFAULT 0, produto_id INTEGER REFERENCES produtos(id),
    onde TEXT NOT NULL DEFAULT 'todos' CHECK (onde IN ('todos','delivery','restaurante')),
    minimo INTEGER NOT NULL DEFAULT 0, dias INTEGER NOT NULL DEFAULT 0, -- dias que o prêmio vale. 0 = não vence
    situacao TEXT NOT NULL DEFAULT 'ligada' CHECK (situacao IN ('ligada','pausada','apagada')), criada_em TEXT NOT NULL);
  -- Todo desconto por código. Com cliente_id, é só daquela pessoa (prêmio ou oferta)
  CREATE TABLE cupons (
    id INTEGER PRIMARY KEY, codigo TEXT NOT NULL,
    premio TEXT NOT NULL CHECK (premio IN ('reais','pct','entrega','produto')),
    valor INTEGER NOT NULL DEFAULT 0, produto_id INTEGER REFERENCES produtos(id),
    onde TEXT NOT NULL DEFAULT 'todos' CHECK (onde IN ('todos','delivery','restaurante')),
    minimo INTEGER NOT NULL DEFAULT 0, vale_ate TEXT NOT NULL DEFAULT '', -- vazio = não vence
    limite INTEGER NOT NULL DEFAULT 0, -- 0 = sem limite de usos
    um_por_cliente INTEGER NOT NULL DEFAULT 1, primeiro_pedido INTEGER NOT NULL DEFAULT 0,
    cliente_id INTEGER REFERENCES clientes(id), campanha_id INTEGER REFERENCES campanhas(id),
    situacao TEXT NOT NULL DEFAULT 'ligado' CHECK (situacao IN ('ligado','pausado','apagado')), criado_em TEXT NOT NULL);
  CREATE UNIQUE INDEX cupom_codigo ON cupons(codigo) WHERE situacao <> 'apagado';
  CREATE INDEX cupom_cliente ON cupons(cliente_id);
  -- Quais pedidos já contaram em cada campanha. cupom_id preenchido = já virou prêmio
  CREATE TABLE fidelidade_pedidos (
    venda_id INTEGER NOT NULL REFERENCES vendas(id), campanha_id INTEGER NOT NULL REFERENCES campanhas(id),
    cliente_id INTEGER NOT NULL REFERENCES clientes(id), cupom_id INTEGER REFERENCES cupons(id),
    PRIMARY KEY (venda_id, campanha_id));
  CREATE INDEX fidelidade_cliente ON fidelidade_pedidos(cliente_id, campanha_id);
  -- cupom_regra é a cópia da regra no dia da venda. cupom_valor é o desconto que valeu quando a conta fechou
  ALTER TABLE vendas ADD COLUMN cupom_id INTEGER REFERENCES cupons(id);
  ALTER TABLE vendas ADD COLUMN cupom_regra TEXT;
  ALTER TABLE vendas ADD COLUMN cupom_valor INTEGER NOT NULL DEFAULT 0;
  CREATE INDEX venda_cupom ON vendas(cupom_id) WHERE cupom_id IS NOT NULL;
  -- ofertas = 1: a pessoa autorizou receber ofertas. Começa em 0: sem autorização, ninguém é chamado (LGPD). oferta_em = último dia em que foi chamada
  ALTER TABLE clientes ADD COLUMN ofertas INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE clientes ADD COLUMN ofertas_em TEXT NOT NULL DEFAULT ''; -- quando autorizou, para o restaurante poder provar
  ALTER TABLE clientes ADD COLUMN oferta_em TEXT NOT NULL DEFAULT '';
  `,
  // Versão 0.7: cardápio online, onde o cliente pede de casa
  `
  ALTER TABLE vendas ADD COLUMN origem TEXT NOT NULL DEFAULT ''; -- 'online' = veio do cardápio online
  ALTER TABLE produtos ADD COLUMN descricao TEXT NOT NULL DEFAULT ''; -- "Pão, carne, queijo e maionese"
  ALTER TABLE produtos ADD COLUMN online INTEGER NOT NULL DEFAULT 1;  -- 0 = só vende no restaurante
  -- Cada celular que já fez um pedido. Guardamos só o hash do código sorteado para ele
  CREATE TABLE aparelhos_online (id INTEGER PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, criado_em TEXT NOT NULL, visto_em TEXT NOT NULL);
  -- O que só o pedido online tem. "codigo" é sorteado e fica no endereço da página de acompanhar
  CREATE TABLE pedidos_online (
    venda_id INTEGER PRIMARY KEY REFERENCES vendas(id), codigo TEXT NOT NULL UNIQUE,
    aparelho_id INTEGER REFERENCES aparelhos_online(id) ON DELETE SET NULL,
    endereco TEXT NOT NULL DEFAULT '', -- o endereço em partes, só até o restaurante aceitar ou recusar
    ofertas INTEGER NOT NULL DEFAULT 0, -- 1 = marcou que quer receber ofertas
    aceito_em TEXT, saiu_em TEXT, entregue_em TEXT);
  CREATE INDEX pedidos_do_aparelho ON pedidos_online (aparelho_id);
  `,
  // Versão 0.7.1: 1 = este bairro cobra pela distância até o restaurante. A coluna taxa vale quando não dá para medir
  'ALTER TABLE bairros ADD COLUMN por_km INTEGER NOT NULL DEFAULT 0',
  // Versão 0.7.2: aviso no celular do cliente quando o pedido muda (servidor/avisos-celular.js)
  `
  -- As chaves deste restaurante, criadas no primeiro uso. "privada" nunca sai daqui
  CREATE TABLE chave_avisos (id INTEGER PRIMARY KEY CHECK (id = 1), publica TEXT NOT NULL, privada TEXT NOT NULL);
  -- Para onde mandar os avisos de um pedido. É apagado quando o pedido acaba. "avisado" = a última etapa que este celular já sabe
  CREATE TABLE avisos_celular (venda_id INTEGER NOT NULL REFERENCES vendas(id) ON DELETE CASCADE, endereco TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL,
    avisado TEXT NOT NULL, criado_em TEXT NOT NULL, PRIMARY KEY (venda_id, endereco));
  `,
  // Versão 0.7.2: 1 = os itens desta categoria saem em destaque na comanda de entrega. As de bebida já começam ligadas
  (db) => {
    db.exec('ALTER TABLE categorias ADD COLUMN destacar INTEGER NOT NULL DEFAULT 0');
    for (const c of db.prepare('SELECT id, nome FROM categorias').all()) if (pareceBebida(c.nome)) db.prepare('UPDATE categorias SET destacar = 1 WHERE id = ?').run(c.id);
  },
  // Versão 0.7.3: o número do pedido volta para 1 todo dia (servidor/sequencia.js). Os pedidos antigos ficam com o número que já tinham
  (db) => {
    db.exec(`ALTER TABLE vendas ADD COLUMN numero INTEGER NOT NULL DEFAULT 0; -- 0 = mesa, que não usa número de pedido
      UPDATE vendas SET numero = id;
      CREATE INDEX vendas_aberta_em ON vendas (aberta_em);
      ALTER TABLE impressoes ADD COLUMN venda_id INTEGER; -- de qual venda é o papel. O título não serve mais para achar, porque o número se repete`);
    for (const i of db.prepare('SELECT id, titulo FROM impressoes').all()) {
      const n = /: (?:Balcão|Entrega|Retirada) (\d+)$/.exec(i.titulo)?.[1];
      if (n) db.prepare('UPDATE impressoes SET venda_id = ? WHERE id = ?').run(Number(n), i.id);
    }
  },
  // Versão 0.8: matriz e filiais (servidor/lojas.js)
  `
  -- Na matriz: cada filial. A chave que ela usa nunca é guardada, só o hash. "situacao" é o último retrato que ela mandou
  CREATE TABLE lojas (
    id INTEGER PRIMARY KEY, nome TEXT NOT NULL, chave_hash TEXT NOT NULL UNIQUE,
    cardapio INTEGER NOT NULL DEFAULT 1,      -- 1 = usa o cardápio da matriz
    preco_proprio INTEGER NOT NULL DEFAULT 0, -- 1 = a filial escolhe os preços dela
    criada_em TEXT NOT NULL, visto_em TEXT NOT NULL DEFAULT '', situacao TEXT NOT NULL DEFAULT '{}', ativo INTEGER NOT NULL DEFAULT 1);
  -- As somas de cada dia de cada filial. Não tem nenhum dado de cliente
  CREATE TABLE loja_dias (
    loja_id INTEGER NOT NULL REFERENCES lojas(id), dia TEXT NOT NULL,
    vendas INTEGER NOT NULL, total INTEGER NOT NULL, entregas INTEGER NOT NULL, descontos INTEGER NOT NULL,
    detalhe TEXT NOT NULL, PRIMARY KEY (loja_id, dia));
  -- Na filial: de qual item da matriz este veio. Vazio = é só desta loja
  ALTER TABLE categorias ADD COLUMN matriz_id INTEGER;
  ALTER TABLE produtos ADD COLUMN matriz_id INTEGER;
  ALTER TABLE opcoes ADD COLUMN matriz_id INTEGER;
  `,
  // Versão 0.9.3: 1 = a comanda deste pedido de balcão já saiu na cozinha. Mesa e delivery não usam: neles ela sai na hora do pedido
  'ALTER TABLE envios ADD COLUMN na_cozinha INTEGER NOT NULL DEFAULT 0',
  // Versão 0.9.4: painel da cozinha (servidor/cozinha.js) e o usuário que só vê esse painel
  `
  -- Vazio = não está no painel. Os pedidos de antes desta versão ficam vazios: o painel começa limpo
  ALTER TABLE envios ADD COLUMN cozinha TEXT NOT NULL DEFAULT '' CHECK (cozinha IN ('','fazer','fazendo','pronto','levado'));
  ALTER TABLE envios ADD COLUMN cozinha_em TEXT NOT NULL DEFAULT ''; -- quando entrou no painel
  ALTER TABLE envios ADD COLUMN pronto_em TEXT NOT NULL DEFAULT '';
  CREATE INDEX envios_no_painel ON envios (cozinha_em) WHERE cozinha IN ('fazer','fazendo','pronto');
  -- Novo tipo de usuário: cozinha. O SQLite não muda uma regra CHECK: é preciso refazer a tabela
  CREATE TABLE funcionarios_novo (
    id INTEGER PRIMARY KEY, nome TEXT NOT NULL,
    papel TEXT NOT NULL CHECK (papel IN ('admin','gestor','atendente','garcom','motoboy','cozinha')),
    pin_hash TEXT NOT NULL, trocar_pin INTEGER NOT NULL DEFAULT 1, ativo INTEGER NOT NULL DEFAULT 1, usuario TEXT NOT NULL DEFAULT '');
  INSERT INTO funcionarios_novo (id, nome, papel, pin_hash, trocar_pin, ativo, usuario) SELECT id, nome, papel, pin_hash, trocar_pin, ativo, usuario FROM funcionarios;
  DROP TABLE funcionarios;
  ALTER TABLE funcionarios_novo RENAME TO funcionarios;
  CREATE UNIQUE INDEX usuario_unico ON funcionarios (usuario) WHERE ativo = 1;
  `,
  // Custo dos produtos (servidor/estoque.js). Vazio (NULL) = ninguém informou, que é diferente de custar zero
  `
  -- Quanto custa UMA unidade, em centavos. É uma média, então pode ter casas depois da vírgula: 24 por R$ 70,00 dá 291.6667
  ALTER TABLE produtos ADD COLUMN custo REAL;
  -- O custo de uma unidade no dia da venda. O custo muda depois, e a venda antiga continua com o dela
  ALTER TABLE venda_itens ADD COLUMN custo REAL;
  -- Quanto valem, em centavos inteiros, todas as unidades deste movimento. Na entrada, é o que foi pago
  ALTER TABLE estoque_movimentos ADD COLUMN custo INTEGER;
  `,
  // 1 = bebida alcoólica: não aparece no cardápio online, porque pela internet é preciso conferir a idade antes (Decreto 12.880/2026).
  // Começa em 0 em todos: quem marca é o restaurante
  'ALTER TABLE produtos ADD COLUMN alcoolico INTEGER NOT NULL DEFAULT 0',
  // WhatsApp: ofertas com dia e hora marcados (servidor/whatsapp.js)
  `
  CREATE TABLE zap_envios (
    id INTEGER PRIMARY KEY, nome TEXT NOT NULL, texto TEXT NOT NULL, com_pdf INTEGER NOT NULL DEFAULT 0,
    hora TEXT NOT NULL, dia TEXT NOT NULL DEFAULT '', -- dia: uma vez só, 2026-12-30. Vazio = repete nos dias de "semana"
    semana TEXT NOT NULL DEFAULT '', -- 0 = domingo: '1,5' é segunda e sexta
    situacao TEXT NOT NULL DEFAULT 'ligado' CHECK (situacao IN ('ligado','pausado','terminado','apagado')),
    aviso TEXT NOT NULL DEFAULT '', rodou_em TEXT NOT NULL DEFAULT '', criado_em TEXT NOT NULL, funcionario_id INTEGER REFERENCES funcionarios(id));
  CREATE TABLE zap_mensagens (
    id INTEGER PRIMARY KEY, envio_id INTEGER NOT NULL REFERENCES zap_envios(id), cliente_id INTEGER NOT NULL REFERENCES clientes(id),
    situacao TEXT NOT NULL DEFAULT 'fila' CHECK (situacao IN ('fila','enviando','enviada','erro','cancelada')),
    erro TEXT NOT NULL DEFAULT '', criada_em TEXT NOT NULL, enviada_em TEXT NOT NULL DEFAULT '');
  CREATE INDEX zap_do_cliente ON zap_mensagens (cliente_id, criada_em);
  CREATE INDEX zap_do_envio ON zap_mensagens (envio_id, criada_em);
  CREATE INDEX zap_na_fila ON zap_mensagens (id) WHERE situacao IN ('fila','enviando');
  `,
];

// Valores usados enquanto a pessoa não personaliza
const CONFIG_PADRAO = {
  configurado: '0', nome_programa: MARCA.nome, nome_restaurante: 'Meu Restaurante', logo: '',
  cor: MARCA.cor, letra: 'normal', qtd_mesas: '12', palavra_mesa: 'Mesa',
  usa_mesas: '1', usa_balcao: '1', usa_delivery: '1', servico_pct: '0',
  impressora_caixa: '', largura_papel: '80', rodape_cupom: 'Obrigado pela preferência!', rede_sem_acento: '0',
  // Modelos de impressão: vazio = modelo padrão (telas/papel.js). logo_papel é o logo já em preto e branco
  modelo_balcao: '', modelo_cozinha: '', modelo_motoboy: '', logo_papel: '',
  // Ajustes do caixa
  pedir_inicial: '1', comprovante_auto: '1', ver_nota: '1', abrir_gaveta: '0', fechamento_cego: '1', desconto_max: '5', avisar_retirada: '50000',
  // Quando o número do pedido volta para 1 (servidor/sequencia.js): 'dia', no horário escolhido, ou 'caixa', ao abrir o caixa
  zerar_pedidos: 'dia', zerar_hora: '05:00',
  // Endereço do túnel, para usar pela internet. Vazio = só na rede do restaurante
  endereco_online: '',
  // Cardápio online (servidor/pedidos-online.js). Valores em centavos; horários em servidor/horarios.js
  online_ligado: '0', online_endereco: '', online_aceitar: '0', online_som: '1', online_buscar: '1', online_minimo: '0', online_prazo: '40 a 60', online_prazo_buscar: '20 a 30',
  online_horarios: '', online_whatsapp: '', online_pausa: '', // pausa: até quando não recebe pedidos
  aceitar_ifood: '0', aceitar_99food: '0', // 1 = aceita sozinho o pedido que chega do aplicativo
  online_icone: '', online_icone_mascara: '', online_icone_de: '', // ícone no celular do cliente (servidor/publico.js); "de" = de qual logo e cor ele foi feito
  online_chamada: '', online_mensagem: '', // divulgação: vazio = o texto padrão da tela
  zap_ligado: '0', // 1 = a pessoa conectou o WhatsApp (servidor/whatsapp.js)
  // Cópia de segurança fora do computador
  pasta_copia: '',
  estoque_bloquear: '1', // 1 = não deixa vender produto controlado que acabou
  fiscal_preparar: '1', fiscal_pedir_cpf: '0', cnpj: '', razao_social: '', inscricao_estadual: '',
  regime_tributario: '', endereco_fiscal: '', municipio_ibge: '', uf: 'RS',
  // Fidelidade, "Quem chamar": quantos pedidos fazem um cliente fiel, dias sem pedir e as ofertas (em centavos)
  fid_vezes: '5', fid_dias: '30', fid_valor: '1000', fid_valor_sumido: '1500', fid_validade: '15',
  // Mapa das entregas: a cidade do restaurante e de onde o motoboy sai
  mapa_uf: '', mapa_cidade: '', origem_rua: '', origem_numero: '', origem_bairro: '',
  // Cadastro da loja. Rua, número e bairro são os de "origem", aí de cima
  loja_telefone: '', loja_cep: '', loja_complemento: '', loja_cidade: '', loja_uf: '',
  // Matriz e filiais (servidor/lojas.js). nome_loja diferencia uma loja da outra: "Centro". As que começam com matriz_ são da filial
  tipo_loja: 'unica', nome_loja: '', loja_id: '', matriz_endereco: '', matriz_chave: '', matriz_nome: '', matriz_cardapio: '', matriz_precos: '0', rede: '',
  taxa_km: '', // faixas da entrega por quilometragem (servidor/taxa.js). Vazio = ninguém usa
};

function abrirBanco(arquivo) {
  if (arquivo !== ':memory:') fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  const db = new DatabaseSync(arquivo);
  // WAL deixa ler e gravar ao mesmo tempo; synchronous FULL protege se faltar luz
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

  // "Preparar" um SQL custa tempo; guardamos os já preparados
  const prontos = new Map();
  const preparar = (sql) => {
    if (!prontos.has(sql)) prontos.set(sql, db.prepare(sql));
    return prontos.get(sql);
  };

  const banco = {
    db,
    // Devolve todas as linhas
    todos: (sql, ...p) => preparar(sql).all(...p),
    // Devolve só a primeira linha (ou undefined)
    um: (sql, ...p) => preparar(sql).get(...p),
    // INSERT/UPDATE/DELETE. Em INSERT, .id traz o número criado
    executar: (sql, ...p) => {
      const r = preparar(sql).run(...p);
      return { id: Number(r.lastInsertRowid), linhas: Number(r.changes) };
    },
    // Transação: ou grava TUDO, ou não grava NADA
    transacao(fn) {
      if (db.isTransaction) return fn();
      db.exec('BEGIN IMMEDIATE');
      try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    config() {
      const c = { ...CONFIG_PADRAO };
      for (const l of banco.todos('SELECT chave, valor FROM config')) c[l.chave] = l.valor;
      return c;
    },
    salvarConfig(novos) {
      for (const [k, v] of Object.entries(novos)) {
        banco.executar('INSERT INTO config (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor', k, String(v));
      }
    },
    // Cópia de segurança segura, mesmo com o sistema em uso
    copiarPara(destino) {
      fs.mkdirSync(path.dirname(destino), { recursive: true });
      const provisorio = destino + '.tmp';
      fs.rmSync(provisorio, { force: true });
      db.prepare('VACUUM INTO ?').run(provisorio);
      fs.renameSync(provisorio, destino);
    },
    fechar: () => db.close(),
  };

  // Roda só as migrações que ainda faltam
  const atual = banco.um('PRAGMA user_version').user_version;
  if (atual > MIGRACOES.length) throw new Error('Este banco foi criado por uma versão mais nova do programa. Atualize o programa.');
  if (atual > 0 && atual < MIGRACOES.length && arquivo !== ':memory:') {
    banco.copiarPara(path.join(path.dirname(arquivo), 'copias', `antes-da-versao-${MIGRACOES.length}.db`));
  }
  // Refazer uma tabela só dá certo com a conferência de ligações desligada. Conferimos tudo antes de gravar.
  db.exec('PRAGMA foreign_keys = OFF');
  for (let i = atual; i < MIGRACOES.length; i++) {
    banco.transacao(() => {
      if (typeof MIGRACOES[i] === 'function') MIGRACOES[i](db); else db.exec(MIGRACOES[i]);
      if (db.prepare('PRAGMA foreign_key_check').all().length) throw new Error('A atualização do banco falhou na conferência. Nada foi mudado.');
      db.exec(`PRAGMA user_version = ${i + 1}`);
    });
  }
  db.exec('PRAGMA foreign_keys = ON');
  return banco;
}

// Data e hora do computador no formato 2026-12-28 19:30:00
function agora(d = new Date()) {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`;
}

module.exports = { abrirBanco, agora, CONFIG_PADRAO, MIGRACOES };
