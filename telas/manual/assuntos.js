// =====================================================================
// TEXTOS DO MANUAL
// Cada assunto tem: id, grupo, nome, ícone, quem pode ver, o que a pessoa
// procura (busca) e as partes. Cada parte tem título, foto, passos e dica.
//
// REGRAS PARA ESCREVER
//  - **Negrito** é só para o nome de um botão ou de uma tela, igualzinho ao
//    que aparece no programa. O teste testes/tela-manual.test.js confere se
//    esse nome ainda existe: se alguém mudar o botão, o teste avisa.
//  - O passo 1 da lista é o número 1 desenhado na foto.
//  - As fotos são tiradas por "npm run manual" (build/manual.js).
// =====================================================================
export const GRUPOS = ['Todo dia', 'No celular', 'Para quem cuida', 'Precisa de ajuda?'];

export const ASSUNTOS = [
  // ---------- Todo dia ----------
  {
    id: 'abrir', grupo: 'Todo dia', nome: 'Abrir o caixa', icone: 'cadeado', papel: 'atendente', tela: 'fechar',
    resumo: 'Faça isto no começo do dia. Com o caixa fechado, não dá para receber.',
    busca: 'começar dia gaveta troco inicial',
    partes: [{
      titulo: 'Antes da primeira venda', foto: 'abrir',
      passos: [
        'Conte o dinheiro que está na gaveta e digite o valor. Se não tem nada, digite 0.',
        'Toque em **Abrir o caixa**.',
      ],
      dica: 'Esse dinheiro é o do troco. No fim do dia, o programa já conta com ele.',
    }],
  },
  {
    id: 'vender', grupo: 'Todo dia', nome: 'Vender no balcão', icone: 'loja', papel: 'atendente', tela: 'caixa',
    resumo: 'Para o cliente que pede e paga na hora.',
    busca: 'caixa venda pedido produto opção sem cebola personalizar',
    partes: [{
      titulo: 'Montar o pedido', foto: 'vender',
      passos: [
        'Toque no produto que o cliente pediu.',
        'Não achou? Digite o nome do produto.',
        'Confira o pedido. Para mudar um item, toque em **Personalizar**.',
        'Toque em **Receber**.',
      ],
      dica: 'A cozinha só recebe o pedido depois do pagamento.',
    }, {
      titulo: 'Quantos e de que jeito', foto: 'opcoes',
      passos: [
        'Ao tocar no produto, diga quantos são.',
        'Marque o que o cliente pediu diferente, como "Sem cebola". Se é tudo normal, não marque nada.',
        'Toque em **Colocar no pedido**.',
      ],
    }],
  },
  {
    id: 'receber', grupo: 'Todo dia', nome: 'Receber e dar o troco', icone: 'dinheiro', papel: 'atendente', tela: 'caixa',
    resumo: 'Vale para o balcão, para as mesas e para o delivery.',
    busca: 'pagamento dinheiro troco pix cartão dividir desconto conta',
    partes: [{
      titulo: 'Receber em dinheiro', foto: 'receber',
      passos: [
        'Escolha como o cliente vai pagar.',
        'Se for dinheiro, digite quanto o cliente entregou.',
        'Veja quanto dar de troco.',
        'Toque no botão de receber.',
      ],
      dica: 'No Pix e no cartão, cobre primeiro na maquininha. O programa só anota que foi pago.',
    }, {
      titulo: 'Dividir a conta', foto: 'dividir',
      passos: [
        'Toque em **Dividir a conta** e escolha **Por pessoas** ou **Por valor**.',
        'Diga quantas pessoas vão pagar. O programa mostra a parte de cada uma.',
        'Receba uma pessoa de cada vez, cada uma do seu jeito.',
      ],
    }],
  },
  {
    id: 'mesas', grupo: 'Todo dia', nome: 'Atender as mesas', icone: 'mesas', papel: 'garcom', tela: 'mesas',
    resumo: 'Funciona igual no computador e no celular do garçom.',
    busca: 'garçom comanda pedido trocar juntar conta cozinha',
    partes: [{
      titulo: 'Fazer um pedido', foto: 'mesa-pedido',
      passos: [
        'Na tela **Mesas**, toque na mesa. Depois toque nos produtos.',
        'Confira o pedido.',
        'Toque em **Enviar para a cozinha**. O pedido sai na impressora da cozinha.',
      ],
    }, {
      titulo: 'O que as cores querem dizer', foto: 'mesas',
      passos: [
        'Branca: a mesa está livre.',
        'Amarela: tem conta aberta. O valor aparece na mesa.',
        'Azul: o cliente quer a conta.',
      ],
    }, {
      titulo: 'Pedir a conta, trocar ou juntar', foto: 'mesa-conta',
      passos: [
        'Toque na mesa e em **Pedir a conta**. O caixa recebe o aviso.',
        'O cliente mudou de lugar? Toque em **Trocar ou juntar** e escolha a outra mesa.',
        'Quer pedir mais? Toque em **Fazer mais um pedido**.',
      ],
      dica: 'Quem recebe o dinheiro é o caixa, em **Contas abertas**.',
    }],
  },
  {
    id: 'delivery', grupo: 'Todo dia', nome: 'Pedido para entregar', icone: 'pedido', papel: 'atendente', tela: 'delivery',
    resumo: 'Para quem pede por telefone ou WhatsApp, para entregar ou para vir buscar.',
    busca: 'delivery telefone endereço cliente novo taxa retirada buscar',
    partes: [{
      titulo: 'Quem está pedindo', foto: 'delivery-cliente',
      passos: [
        'Digite o telefone ou o nome do cliente.',
        'Se ele já comprou antes, toque no nome. O endereço já vem junto.',
        'Se é a primeira vez, toque em **Cliente novo** e preencha.',
      ],
    }, {
      titulo: 'O pedido e o pagamento', foto: 'delivery-pedido',
      passos: [
        'Toque nos produtos.',
        'Escolha como o cliente vai pagar. Em dinheiro, diga o troco para quanto.',
        'Confira o total, que já soma a taxa de entrega.',
        'Toque em **Enviar para a cozinha**.',
      ],
      dica: 'O cliente vai passar para pegar? Toque em **Vem buscar**. Não cobra taxa.',
    }],
  },
  {
    id: 'entregas', grupo: 'Todo dia', nome: 'Acompanhar as entregas', icone: 'moto', papel: 'atendente', tela: 'entregas',
    resumo: 'Mostra onde está cada pedido, da cozinha até a casa do cliente.',
    busca: 'motoboy rua cozinha entregue saiu',
    partes: [{
      titulo: 'Cada coluna é uma etapa', foto: 'entregas',
      passos: [
        '**Na cozinha**: o pedido está sendo preparado.',
        'Quando sair, toque em **Saiu para entrega**. Se o motoboy usa o celular, isso acontece sozinho.',
        '**Na rua**: o pedido está com o motoboy.',
      ],
    }],
  },
  {
    id: 'clientes', grupo: 'Todo dia', nome: 'Cadastro de clientes', icone: 'clientes', papel: 'atendente', tela: 'clientes',
    resumo: 'Guarda o nome, o telefone e os endereços para o próximo pedido ser mais rápido.',
    busca: 'telefone endereço lgpd apagar dados mudar',
    partes: [{
      titulo: 'Achar e corrigir', foto: 'clientes',
      passos: [
        'Digite o nome ou o telefone.',
        'Toque no cliente para ver o cadastro.',
        'Corrija o que precisar e salve.',
      ],
      dica: 'O cliente pediu os dados dele, ou pediu para apagar? Os dois botões estão no fim do cadastro.',
    }],
  },
  {
    id: 'fechar', grupo: 'Todo dia', nome: 'Fechar o caixa', icone: 'cadeado', papel: 'atendente', tela: 'fechar',
    resumo: 'Faça isto no fim do dia, ou na troca de turno.',
    busca: 'sangria retirada reforço gaveta diferença contar fim do dia',
    partes: [{
      titulo: 'Contar e fechar', foto: 'fechar',
      passos: [
        'Conte todas as notas e moedas da gaveta e digite o valor.',
        'Toque em **Fechar o caixa**. O programa mostra se está certo, se falta ou se sobra.',
        'Tirou dinheiro da gaveta durante o dia? Anote na hora em **Retirar dinheiro**.',
        'Colocou mais troco? Anote em **Colocar dinheiro**.',
      ],
      dica: 'Depois de fechar, não dá para mudar o valor contado. Conte com calma.',
    }],
  },

  // ---------- No celular ----------
  {
    id: 'celular', grupo: 'No celular', nome: 'Colocar no celular', icone: 'celular', papel: 'gestor', tela: 'ajustes/celulares',
    resumo: 'O garçom e o motoboy usam o próprio celular. Só precisa estar no Wi-Fi do restaurante.',
    busca: 'garçom aplicativo apk instalar qr code wifi iphone android',
    partes: [{
      titulo: 'Ligar um celular', foto: 'celulares',
      passos: [
        'Ligue o celular no Wi-Fi do restaurante e aponte a câmera para o código.',
        'Se a câmera não abrir, digite este endereço no navegador do celular.',
      ],
      dica: 'Android: toque em **Baixar no celular**. iPhone: toque em **Usar no navegador**.',
    }],
  },
  {
    id: 'motoboy', grupo: 'No celular', nome: 'O celular do motoboy', icone: 'moto', papel: 'gestor', tela: 'ajustes/usuarios',
    resumo: 'O motoboy vê só as entregas, já na ordem do mais perto para o mais longe.',
    busca: 'rota mapa waze google maps entrega sem internet',
    partes: [{
      titulo: 'Escolher os pedidos', foto: 'motoboy-lista', celular: true,
      passos: [
        'Marque os pedidos que vai levar.',
        'Toque em sair. A hora da saída fica anotada e a rota aparece.',
      ],
    }, {
      titulo: 'Na rua', foto: 'motoboy-rota', celular: true,
      passos: [
        'Abra o caminho no Google Maps ou no **Waze**.',
        'Na porta do cliente, toque em **Cheguei** e depois em **Entreguei**.',
        'Não conseguiu entregar? Toque em **Não deu** e diga o motivo.',
      ],
      dica: 'Ficou sem internet? Pode continuar. O celular guarda tudo e manda para o caixa quando voltar.',
    }],
  },

  // ---------- Para quem cuida ----------
  {
    id: 'cardapio', grupo: 'Para quem cuida', nome: 'Mudar o cardápio', icone: 'cardapio', papel: 'gestor', tela: 'ajustes/cardapio',
    resumo: 'Produtos, preços, fotos e as escolhas do cliente, como "Sem cebola".',
    busca: 'produto preço foto categoria opção em falta',
    partes: [{
      titulo: 'Criar ou mudar um produto', foto: 'cardapio',
      passos: [
        'Escolha entre **Produtos**, **Categorias** e **Opções**.',
        'Para criar, toque em **Novo produto**.',
        'Para mudar o preço, o nome ou a foto, toque em **Mudar** no produto.',
      ],
      dica: 'Acabou hoje? Toque em **Tem hoje** no produto. Ele muda para **Em falta** até você tocar de novo.',
    }],
  },
  {
    id: 'estoque', grupo: 'Para quem cuida', nome: 'Controlar o estoque', icone: 'estoque', papel: 'gestor', tela: 'estoque',
    resumo: 'Você escolhe quais produtos controlar. Funciona bem para bebidas e doces prontos.',
    busca: 'mercadoria chegou perda contagem acabando',
    partes: [{
      titulo: 'Quando a quantidade muda', foto: 'estoque',
      passos: [
        'Chegou mercadoria? Toque em **Chegou**.',
        'Venceu, caiu ou estragou? Toque em **Perdi**.',
        'Contou e deu diferente? Toque em **Contei** e digite quantos existem de verdade.',
      ],
      dica: 'Cada venda diminui a quantidade sozinha. Se a venda for cancelada, o produto volta.',
    }],
  },
  {
    id: 'relatorios', grupo: 'Para quem cuida', nome: 'Ver quanto vendeu', icone: 'grafico', papel: 'gestor', tela: 'relatorios',
    resumo: 'Quanto vendeu, o que mais saiu e como os clientes pagaram.',
    busca: 'relatório vendas total planilha excel cancelar venda fechamento',
    partes: [{
      titulo: 'Escolher o período', foto: 'relatorios',
      passos: [
        'Escolha o dia ou o mês. Para outras datas, toque em **Escolher datas**.',
        'Veja o total e os produtos mais vendidos.',
        'Para abrir no Excel, toque em **Baixar planilha**.',
      ],
    }],
  },
  {
    id: 'usuarios', grupo: 'Para quem cuida', nome: 'Usuários e senhas', icone: 'pessoa', papel: 'admin', tela: 'ajustes/usuarios',
    resumo: 'Cada pessoa entra com o próprio usuário e a própria senha.',
    busca: 'esqueceu senha funcionário garçom atendente gestor admin cadastrar',
    partes: [{
      titulo: 'Cadastrar uma pessoa', foto: 'usuarios',
      passos: [
        'Toque em **Novo usuário**, escreva o nome e escolha o tipo.',
        'Anote a senha provisória e entregue para a pessoa. Ela cria a própria senha ao entrar.',
      ],
      dica: 'Cadastre dois Admins. Se só existir um e ele esquecer a senha, ninguém consegue criar outra.',
    }],
  },
  {
    id: 'bairros', grupo: 'Para quem cuida', nome: 'Taxas de entrega', icone: 'bairro', papel: 'gestor', tela: 'ajustes/bairros',
    resumo: 'Cada bairro tem a sua taxa. O delivery soma sozinho.',
    busca: 'bairro frete entrega grátis mapa cidade',
    partes: [{
      titulo: 'Bairro e valor', foto: 'bairros',
      passos: [
        'Toque em **Novo bairro**.',
        'Para trocar o valor, toque em **Mudar**.',
      ],
      dica: 'Entrega grátis? Digite 0 na taxa.',
    }],
  },
  {
    id: 'impressoras', grupo: 'Para quem cuida', nome: 'Impressoras e papéis', icone: 'impressora', papel: 'gestor', tela: 'ajustes/impressoras',
    resumo: 'Uma impressora no caixa e outra na cozinha, ou a mesma nos dois lugares.',
    busca: 'cupom comanda modelo tamanho letra cozinha teste',
    partes: [{
      titulo: 'Escolher as impressoras', foto: 'impressoras',
      passos: [
        'Em cada lugar, toque em **Mudar** e escolha a impressora.',
        'Toque em **Testar** e veja se o papel saiu.',
      ],
    }, {
      titulo: 'Mudar o que sai no papel', foto: 'modelos',
      passos: [
        'Em **Modelos de impressão**, escolha o papel: **Balcão**, **Cozinha** ou **Motoboy**.',
        'Ligue, desligue, mude o tamanho e a ordem de cada parte.',
        'Veja ao lado como vai ficar e toque em **Salvar**.',
      ],
      dica: 'Não gostou? Toque em **Voltar ao padrão**.',
    }],
  },
  {
    id: 'copia', grupo: 'Para quem cuida', nome: 'Cópia de segurança', icone: 'copia', papel: 'admin', tela: 'ajustes/copia',
    resumo: 'Se o computador estragar ou for roubado, é a cópia que salva as suas vendas e clientes.',
    busca: 'backup pendrive nuvem senha perder dados',
    partes: [{
      titulo: 'Guardar fora do computador', foto: 'copia',
      passos: [
        'Toque em **Escolher a pasta** e escolha um pendrive ou uma pasta do Google Drive.',
        'Crie uma senha para a cópia e anote num papel.',
      ],
      dica: 'Sem essa senha ninguém abre a cópia, nem quem fez o programa.',
    }],
  },

  // ---------- Precisa de ajuda? ----------
  {
    id: 'problemas', grupo: 'Precisa de ajuda?', nome: 'Se algo der errado', icone: 'alerta', papel: 'garcom',
    resumo: 'Os problemas mais comuns e o que fazer.',
    busca: 'erro impressora não saiu papel conexão wifi senha atualização travou',
    partes: [{
      titulo: 'O papel não saiu',
      passos: [
        'Veja se a impressora está ligada e com papel.',
        'Na tela **Caixa**, toque no botão vermelho **Não saiu na impressora**.',
        'Toque em **Imprimir de novo**. O pedido não se perde.',
      ],
    }, {
      titulo: 'O celular diz "Sem conexão com o caixa"',
      passos: [
        'Veja se o computador principal está ligado, com o programa aberto.',
        'Veja se o celular está no Wi-Fi do restaurante, e não nos dados móveis.',
        'Se nunca abriu, peça ao Admin para tocar em **Liberar no Windows**, em Ajustes, Celulares.',
      ],
    }, {
      titulo: 'A conexão caiu na hora de receber',
      passos: [
        'Toque em **Conferir o pagamento**. O cliente não é cobrado duas vezes.',
      ],
    }, {
      titulo: 'Esqueci a senha',
      passos: [
        'Fale com o Admin. Ele cria uma senha provisória em Ajustes, **Usuários**.',
      ],
    }, {
      titulo: 'Apareceu "Atualização disponível"',
      passos: [
        'Termine o pedido que está na tela.',
        'Toque em **Atualizar**. O programa fecha e abre de novo sozinho, sem perder nada.',
      ],
    }],
  },
];
