// =====================================================================
// TEXTOS DO MANUAL
// Cada assunto tem: id, grupo, nome, ícone, quem pode ver, o que a pessoa
// procura (busca) e as partes. Cada parte tem título, foto, passos e dica.
//
// REGRAS PARA ESCREVER
//  - **Negrito** é só para o nome de um botão ou de uma tela, igualzinho ao
//    que aparece no programa. O teste testes/tela-manual.test.js confere se
//    esse nome ainda existe: se alguém mudar o botão, o teste avisa.
//  - teclas: [['F10', 'o que faz']] mostra uma tabela de teclas no lugar dos passos.
//  - video: true mostra o vídeo do programa (telas/manual/video.mp4).
//  - O passo 1 da lista é o número 1 desenhado na foto.
//  - As fotos são tiradas por "npm run manual" (build/manual.js).
// =====================================================================
export const GRUPOS = ['Comece por aqui', 'Todo dia', 'No celular', 'Para quem cuida', 'Precisa de ajuda?'];

export const ASSUNTOS = [
  {
    id: 'video', grupo: 'Comece por aqui', nome: 'Ver o vídeo', icone: 'video', papel: 'atendente',
    resumo: 'Conheça o programa em pouco mais de 2 minutos.',
    busca: 'demonstração filme assistir baixar conhecer',
    partes: [{ titulo: 'O programa em funcionamento', video: true, passos: [] }],
  },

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
    resumo: 'Para o cliente que pede no balcão. Ele pode pagar na hora ou depois.',
    busca: 'caixa venda pedido produto opção sem cebola personalizar cozinha comanda enviar pagar depois',
    partes: [{
      titulo: 'Montar o pedido', foto: 'vender',
      passos: [
        'Toque no produto que o cliente pediu. Eles aparecem todos, separados por categoria.',
        'Não achou? Digite o nome do produto.',
        'Confira o pedido. Para mudar um item, toque em **Personalizar**.',
        'Vai pagar agora? Toque em **Receber**. A cozinha recebe o pedido quando você recebe ou fecha a janela.',
        'Vai pagar depois? Toque em **Enviar para a cozinha**. A conta fica em **Contas abertas**, para receber quando o cliente for pagar.',
      ],
      dica: 'Pode enviar para a cozinha mesmo com o caixa fechado. Só para receber ele precisa estar aberto.',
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
        'Se for dinheiro, digite quanto o cliente entregou. O campo já vem pronto para digitar.',
        'Veja quanto dar de troco.',
        'Toque no botão de receber.',
      ],
      dica: 'No Pix e no cartão, cobre primeiro na maquininha. O programa só anota que foi pago.',
    }, {
      titulo: 'Ver a nota antes de imprimir', foto: 'nota',
      passos: [
        'Depois de receber, a nota aparece do jeito que vai sair no papel.',
        'Toque em **Imprimir**.',
        'O cliente não quer? Toque em **Não imprimir**.',
      ],
      dica: 'Dá para desligar esta tela em Ajustes, Caixa: **Ver a nota antes de imprimir**.',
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
      titulo: 'Quando a mesa está ocupada', foto: 'mesa-conta',
      passos: [
        'Toque na mesa: aparece tudo o que já foi pedido, com a hora. O cliente quer pagar? Toque em **Pedir a conta** e o caixa recebe o aviso.',
        'Mudou de lugar, ou juntou mesas? Toque em **Trocar ou juntar**.',
        'Quer pedir mais? Toque em **Fazer mais um pedido**.',
      ],
      dica: 'Quem recebe o dinheiro é o caixa, em **Contas abertas**.',
    }, {
      titulo: 'Trocar ou juntar mesas', foto: 'juntar',
      passos: [
        'O cliente mudou de lugar? Fique em **Trocar de mesa** e toque na mesa nova.',
        'Várias mesas numa conta só? Toque em **Juntar mesas**.',
        'Toque em todas que vão ficar juntas, livres ou ocupadas.',
        'Confirme no botão de baixo.',
      ],
      dica: 'Quando a conta é paga, as mesas juntas ficam livres sozinhas.',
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
        'Se é a primeira vez, toque em **Cliente novo** e preencha. Ao digitar a rua, o bairro e a taxa aparecem.',
      ],
      dica: 'A rua passa por mais de um bairro? O programa mostra as opções. Toque na certa.',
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
    id: 'cozinha', grupo: 'Todo dia', nome: 'Painel da cozinha', icone: 'cozinha', papel: 'atendente', tela: 'cozinha',
    resumo: 'Todos os pedidos num lugar só: balcão, mesas, delivery, cardápio online e aplicativos.',
    busca: 'cozinha painel kanban preparar fazendo pronto tv tablet cozinheiro chapa atrasado',
    partes: [{
      titulo: 'Um botão por etapa', foto: 'cozinha',
      passos: [
        'O pedido chega sozinho em **Fazer**, com um som. O mais antigo fica em cima.',
        'Vai fazer? Toque em **Começar**.',
        'Terminou? Toque em **Pronto**. Se for entrega, a tela **Entregas** mostra **Pronto na cozinha**.',
        'Alguém levou? Toque em **Já levaram**, e o pedido sai do painel.',
      ],
      dica: 'O tempo fica amarelo com 15 minutos e vermelho com 30. Tocou errado? A seta ao lado do botão volta uma etapa.',
    }, {
      titulo: 'Deixar na cozinha, numa TV, num tablet ou num celular',
      passos: [
        'O Admin vai em **Ajustes**, **Usuários**, toca em **Novo usuário** e escolhe o tipo **Cozinha**.',
        'No aparelho da cozinha, abra o programa e entre com esse usuário. Ele abre direto no painel e não vê o caixa.',
        'Toque uma vez na tela, para o aparelho liberar o som.',
      ],
      dica: 'A comanda continua saindo na impressora, como antes. O painel é um complemento.',
    }],
  },
  {
    id: 'entregas', grupo: 'Todo dia', nome: 'Acompanhar as entregas', icone: 'moto', papel: 'atendente', tela: 'entregas',
    resumo: 'Mostra onde está cada pedido, da cozinha até a casa do cliente.',
    busca: 'motoboy rua cozinha entregue saiu ifood 99 aplicativo número sequência zerar numeração',
    partes: [{
      titulo: 'Cada coluna é uma etapa', foto: 'entregas',
      passos: [
        '**Na cozinha**: o pedido está sendo preparado.',
        'Quando sair, toque em **Saiu para entrega**. Se o motoboy usa o celular, isso acontece sozinho.',
        '**Na rua**: o pedido está com o motoboy.',
        '**Entregues**: o pedido chegou no cliente.',
      ],
      dica: 'Pedido do iFood ou da 99 segue a mesma numeração da loja. O número que ele tem no aplicativo aparece embaixo.',
    }, {
      titulo: 'O número do pedido volta para o 1',
      passos: [
        'Todo dia, às 05:00, a numeração começa de novo no 1. Balcão, entrega e retirada seguem a mesma sequência.',
        'Para mudar o horário, ou voltar para o 1 ao abrir o caixa, o gestor vai em **Ajustes**, **Caixa**, **Número do pedido**.',
        'Um pedido de antes da virada que ainda está aberto aparece com a data, como "7 (28/12)". Se for do mesmo dia, aparece com a hora.',
      ],
    }, {
      titulo: 'Receber o dinheiro do motoboy', foto: 'acertar',
      passos: [
        'O pedido entregue fica amarelo enquanto o dinheiro não chega no caixa.',
        'Quando o motoboy voltar, toque em **Receber do motoboy**.',
      ],
    }],
  },
  {
    id: 'pedido-online', grupo: 'Todo dia', nome: 'Pedido do cardápio online', icone: 'celular', papel: 'atendente', tela: 'entregas',
    resumo: 'O cliente pede de casa, pelo celular, e o pedido aparece em Entregas.',
    busca: 'internet aceitar recusar site som pausar whatsapp novo',
    partes: [{
      titulo: 'Quando chega um pedido', foto: 'online-novo',
      passos: [
        'O computador toca um som, e o pedido aparece na coluna **Novos**.',
        'O aviso aparece em qualquer tela e toca até alguém responder. Toque em **Aceitar pedido**: a comanda sai na cozinha.',
        'Ficou com dúvida? Toque em **WhatsApp** para falar com o cliente.',
        'Não dá para fazer? Toque em **Recusar** e escolha o motivo. O cliente vê o motivo na hora.',
        'O cliente que aceitou os avisos recebe cada mudança no celular. Para os outros, toque em **Avisar no WhatsApp**: a mensagem já vem pronta.',
        'Quer que a comanda saia sem ninguém tocar? Ligue **Aceitar sozinho** em **Ajustes > Cardápio online**. Para o iFood e a 99, fica em **Ajustes > Aplicativos**.',
      ],
      dica: 'Muito movimento? Toque em **Pausar**, no alto da tela. O cardápio volta sozinho na próxima abertura.',
    }],
  },
  {
    id: 'clientes', grupo: 'Todo dia', nome: 'Cadastro de clientes', icone: 'clientes', papel: 'atendente', tela: 'clientes',
    resumo: 'Guarda o nome, o telefone e os endereços para o próximo pedido ser mais rápido.',
    busca: 'adicionar cadastrar novo telefone endereço lgpd apagar dados mudar',
    partes: [{
      titulo: 'Cadastrar um cliente',
      passos: [
        'Na tela **Clientes**, toque em **Adicionar cliente**.',
        'Escreva o nome e o telefone. O endereço pode ficar para depois.',
        'Ao digitar a rua, o bairro aparece sozinho. Toque em **Salvar cliente**.',
      ],
      dica: 'Se o telefone já tem cadastro, o programa abre o cadastro dele.',
    }, {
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

  {
    id: 'atalhos', grupo: 'Todo dia', nome: 'Usar o teclado', icone: 'teclado', papel: 'atendente',
    resumo: 'Não precisa decorar: a tecla aparece escrita em cada botão. Quem usa muito fica bem mais rápido.',
    busca: 'atalho tecla f1 f10 alt enter esc rápido mouse',
    partes: [{
      titulo: 'Onde ver as teclas', foto: 'atalhos',
      passos: [
        'A tecla de cada tela está no menu. A F1 abre o **Caixa**, a F2 abre as **Mesas**.',
        'Toque em **Atalhos** para ver todas as teclas da tela aberta.',
      ],
    }, {
      titulo: 'As que mais ajudam',
      teclas: [
        ['F10', 'Aperta o botão principal da tela: receber, enviar...'], ['Enter', 'Confirma a janela aberta'], ['Esc', 'Fecha a janela ou volta'],
        ['Letras', 'Comece a escrever e o programa procura o produto'], ['Setas', 'Andam entre os botões'], ['1 a 9', 'Na hora de receber, escolhem a forma de pagamento'],
        ['Alt+1 a 9', 'Trocam a categoria do cardápio. Alt+0 mostra todos'], ['Alt+V', 'No caixa, vai para Vender'], ['Alt+A', 'No caixa, vai para Contas abertas'], ['Alt+E', 'No caixa, envia o pedido para a cozinha'],
        ['Alt+J', 'Troca ou junta mesas'], ['Alt+L', 'Limpa o pedido'], ['F12', 'Abre este manual'],
      ],
      passos: [],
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
        'Toque nos pedidos que vai levar.',
        'Ou toque na câmera e aponte para o código que sai no fim da comanda.',
        'Toque em sair. Se houver bebida, a tela mostra quais são: confira e toque em **Peguei tudo, sair**.',
        'A hora da saída fica anotada e a rota aparece.',
      ],
      dica: 'A câmera comum do celular também lê o código e já abre o programa com o pedido marcado. Se não ler, digite o número do pedido. Se houver um antigo com o mesmo número, vale o de agora.',
    }, {
      titulo: 'Na rua', foto: 'motoboy-rota', celular: true,
      passos: [
        'Toque em **Abrir no Google Maps**, ou em **Waze**.',
        'Na porta do cliente, toque em **Cheguei** e depois em **Entreguei**. A tela diz quanto cobrar.',
        'Não conseguiu entregar? Toque em **Não deu** e diga o motivo.',
      ],
      dica: 'Ficou sem internet? Pode continuar. O celular guarda tudo e manda para o caixa quando voltar.',
    }],
  },

  // ---------- Para quem cuida ----------
  {
    id: 'cardapio', grupo: 'Para quem cuida', nome: 'Mudar o cardápio', icone: 'cardapio', papel: 'gestor', tela: 'ajustes/cardapio',
    resumo: 'Produtos, preços, fotos e as escolhas do cliente, como "Sem cebola".',
    busca: 'produto preço foto categoria opção adicional adicionais em falta bebida destacar esquecer copiar importar ifood 99 planilha excel',
    partes: [{
      titulo: 'Criar ou mudar um produto', foto: 'cardapio',
      passos: [
        'Escolha entre **Produtos**, **Categorias** e **Opções**.',
        'Para criar, toque em **Novo produto**.',
        'Para mudar o preço, o nome ou a foto, toque em **Mudar** no produto.',
      ],
      dica: 'Acabou hoje? Toque em **Tem hoje** no produto. Ele muda para **Em falta** até você tocar de novo.',
    }, {
      titulo: 'Não esquecer as bebidas da entrega',
      passos: [
        'Em **Categorias**, toque em **Mudar** na categoria.',
        'Em **Destacar na entrega?**, escolha **Sim**. As de bebida já vêm ligadas.',
        'Os itens dela saem numa faixa preta na comanda, na tela **Entregas** e no celular do motoboy.',
      ],
    }, {
      titulo: 'Usar os mesmos adicionais em outra categoria',
      passos: [
        'Em **Opções**, ache a categoria que vai receber e toque em **Copiar de outra**.',
        'Em **Copiar de**, escolha a categoria que já tem os adicionais.',
        'Desmarque o que não quiser e toque em Copiar. O que já existe não é repetido.',
      ],
      dica: 'O preço vai junto. Depois, cada categoria tem o seu: mudar em uma não muda na outra.',
    }, {
      titulo: 'Copiar o cardápio do iFood, da 99 ou de uma planilha',
      passos: [
        'Em **Produtos**, toque em **Copiar cardápio** e escolha de onde ele vem.',
        'Para o iFood e a 99, o Admin preenche antes os dados de acesso em Ajustes, **Aplicativos**. A planilha não precisa de nada.',
        'Confira a lista. O que é novo já vem marcado. O que já existe vem desmarcado, para não trocar o seu preço sem querer.',
        'Toque em Copiar. As fotos chegam logo depois.',
      ],
      dica: 'Pizza não é copiada, porque tem tamanho e sabor. Os preços são os do aplicativo: confira antes de vender no balcão.',
    }],
  },
  {
    id: 'cardapio-online', grupo: 'Para quem cuida', nome: 'Ligar o cardápio online', icone: 'celular', papel: 'gestor', tela: 'ajustes/online',
    resumo: 'Uma página do seu restaurante para o cliente pedir de casa. Ele paga na entrega. Vem desligada.',
    busca: 'internet site delivery cloudflare túnel horário qr code whatsapp pedido mínimo',
    partes: [{
      titulo: 'Antes de ligar', foto: 'online-ajustes',
      passos: [
        'Preencha o horário de atendimento. Fora dele, o cliente vê o cardápio, mas não consegue pedir.',
        'Diga em quanto tempo entrega, o pedido mínimo e o seu WhatsApp.',
        'Preencha CNPJ, razão social, endereço e telefone em **Cadastro da loja**. A lei pede, e eles aparecem no fim do cardápio.',
        'Em **Cardápio online ligado**, toque em Sim. Depois salve no botão de baixo.',
      ],
      dica: 'As taxas são as de **Bairros e taxas**. Para esconder um produto, abra o produto em Ajustes, **Cardápio**. Se ele for bebida alcoólica, marque **É bebida alcoólica?**: ele sai do cardápio online e continua no caixa.',
    }, {
      titulo: 'Criar o endereço dos clientes', foto: 'online-endereco',
      passos: [
        'Precisa de uma conta do Cloudflare. No túnel deste computador, crie um endereço e aponte para o que aparece na tela.',
        'Digite aqui o endereço que você criou.',
        'Toque em **Testar e ligar**. O programa confere se está tudo certo.',
      ],
      dica: 'Só o Admin faz esta parte. O computador precisa ficar ligado para receber pedidos. O endereço do Wi-Fi, logo abaixo, serve para testar no celular.',
    }, {
      titulo: 'Divulgar para os clientes',
      passos: [
        'Em **Divulgar o cardápio**, escreva uma chamada curta e toque em **Cartaz em folha A4**, ou em **Na impressora do caixa** para um papel pequeno.',
        'Confira a mensagem para o WhatsApp. O link entra sozinho no fim.',
        'Toque em **Abrir no WhatsApp** e escolha para quem mandar.',
      ],
      dica: 'Esta parte só aparece depois que o endereço dos clientes está ligado.',
    }, {
      titulo: 'Mandar o cardápio em PDF',
      passos: [
        'Em **Cardápio em PDF**, toque em **Baixar o cardápio em PDF**. Entra só o que está disponível agora.',
        'No WhatsApp, anexe o arquivo como documento.',
      ],
      dica: 'Mudou um preço ou acabou um produto? Baixe de novo antes de mandar.',
    }],
  },
  {
    id: 'whatsapp', grupo: 'Para quem cuida', nome: 'Ofertas no WhatsApp', icone: 'recado', papel: 'gestor', tela: 'ajustes/whatsapp',
    partes: [{
      titulo: 'Conectar o WhatsApp',
      passos: [
        'No computador principal, abra **Ajustes** e toque em **WhatsApp**.',
        'Leia o aviso, marque **Entendi que o número pode ser bloqueado** e toque em **Conectar o WhatsApp**.',
        'No celular, abra o WhatsApp, toque em **Aparelhos conectados** e em **Conectar um aparelho**. Aponte a câmera para o código.',
      ],
      dica: 'Use um número só para as ofertas. Esta não é a ferramenta oficial do WhatsApp, e ele pode bloquear o número sem avisar.',
    }, {
      titulo: 'Marcar uma oferta',
      passos: [
        'Toque em **Novo envio** e escreva a mensagem.',
        'Escolha se vai junto o cardápio em PDF. Ele é feito na hora, só com o que está disponível.',
        'Escolha o dia ou os dias da semana, e o horário.',
        'Abra **Testar no meu celular** e toque em **Enviar um teste** para ver como chega.',
      ],
      dica: 'Só recebe quem autorizou, no máximo uma oferta por dia. Quem responde NÃO sai da lista sozinho.',
    }],
  },
  {
    id: 'fidelidade', grupo: 'Para quem cuida', nome: 'Fidelidade e cupons', icone: 'presente', papel: 'gestor', tela: 'fidelidade',
    resumo: 'Dê um prêmio para quem pede sempre e descontos para trazer clientes de volta.',
    busca: 'campanha desconto prêmio promoção código whatsapp cliente fiel sumiu',
    partes: [{
      titulo: 'Criar uma campanha', foto: 'fid-campanha',
      passos: [
        'Em **Campanhas**, toque em **Nova campanha** e diga de quantos em quantos pedidos o cliente ganha.',
        'Escolha o que ele ganha: desconto, entrega grátis ou um produto.',
        'Diga o valor. O programa mostra quanto isso custa para você.',
        'Toque em **Começar a campanha**.',
      ],
      dica: 'Conta cada pedido pago com o nome do cliente. No Caixa, escolha o cliente antes de receber.',
    }, {
      titulo: 'Criar um cupom', foto: 'fid-cupons',
      passos: [
        'Toque em **Cupons**.',
        'Toque em **Novo cupom**, escreva o código e o desconto.',
        'Para pausar, mudar ou apagar, toque em **Mudar**.',
      ],
      dica: 'O cliente diz o código no balcão ou digita no cardápio online. Vale um desconto por pedido.',
    }, {
      titulo: 'Chamar um cliente de volta',
      passos: [
        'Toque em **Quem chamar**. O programa mostra quem pede sempre e quem sumiu.',
        'Toque no nome e confira a mensagem, que já vem pronta com o desconto.',
        'Toque em **Abrir no WhatsApp** e envie.',
      ],
      dica: 'Só aparece quem aceitou receber ofertas. Pergunte ao cliente e marque **Aceita receber ofertas?** no cadastro dele.',
    }],
  },
  {
    id: 'estoque', grupo: 'Para quem cuida', nome: 'Controlar o estoque', icone: 'estoque', papel: 'gestor', tela: 'estoque',
    resumo: 'Você escolhe quais produtos controlar. Funciona bem para bebidas e doces prontos.',
    busca: 'mercadoria chegou perda contagem acabando custo compra lucro margem',
    partes: [{
      titulo: 'Quando a quantidade muda', foto: 'estoque',
      passos: [
        'Chegou mercadoria? Toque em **Chegou**.',
        'Venceu, caiu ou estragou? Toque em **Perdi**.',
        'Contou e deu diferente? Toque em **Contei** e digite quantos existem de verdade.',
      ],
      dica: 'Cada venda diminui a quantidade sozinha. Se a venda for cancelada, o produto volta.',
    }, {
      titulo: 'Quanto a mercadoria custou', foto: 'custo',
      passos: [
        'Em **Chegou**, diga quantos vieram e quanto custou.',
        'Escolha se o valor é **Por tudo** ou de **Cada um**.',
        'A lista mostra quanto custa cada um, por quanto você vende e quanto sobra. Para corrigir, toque no custo.',
      ],
      dica: 'Quando o preço da compra muda, o programa faz a média sozinho. Lanche também pode ter custo: em Ajustes, no Cardápio, toque em **Mudar**.',
    }],
  },
  {
    id: 'relatorios', grupo: 'Para quem cuida', nome: 'Ver quanto vendeu', icone: 'grafico', papel: 'gestor', tela: 'relatorios',
    resumo: 'Quanto vendeu, o que mais saiu e como os clientes pagaram.',
    busca: 'relatório financeiro estoque custo sobra lucro compras perdas vendas total planilha excel cancelar venda fechamento',
    partes: [{
      titulo: 'Escolher o período', foto: 'relatorios',
      passos: [
        'Escolha o dia ou o mês. Para outras datas, toque em **Escolher datas**.',
        'Veja o total e os produtos mais vendidos.',
        'Para abrir no Excel, toque em **Baixar planilha**.',
      ],
    }, {
      titulo: 'Quanto sobrou depois do custo', foto: 'relatorio-estoque',
      passos: [
        'No alto da tela de relatórios, toque em **Estoque**.',
        'Veja quanto sobrou nas vendas, já sem o custo dos produtos.',
        'Confira também quanto gastou em compras e quanto perdeu.',
      ],
      dica: 'Produto sem custo fica fora da conta e aparece em **Vendidos sem custo**. Luz, gás, taxas e salários não são descontados.',
    }],
  },
  {
    id: 'lojas', grupo: 'Para quem cuida', nome: 'Matriz e filiais', icone: 'lojas', papel: 'admin', tela: 'ajustes/lojas',
    resumo: 'Para quem tem mais de uma loja: a matriz vê as vendas e o estoque de todas.',
    busca: 'filial loja rede unidade comunicar código ligar cardápio central total',
    partes: [{
      titulo: 'Criar a filial, na matriz', foto: 'filial',
      passos: [
        'Escolha **É a matriz** e toque em **Salvar**.',
        'Toque em **Nova filial**, escreva o nome e crie o código.',
        'Mande o código só para quem cuida da filial. Se perder, toque em **Gerar outro código**.',
      ],
      dica: 'Lojas em lugares diferentes precisam da internet. Ligue antes **Usar pela internet**, em **Celulares**. Só a matriz precisa disso.',
    }, {
      titulo: 'Ligar a filial', passos: [
        'No computador principal da filial, abra **Ajustes** e depois **Matriz e filiais**.',
        'Escolha **É uma filial** e toque em **Salvar**.',
        'Cole o código e toque em **Ligar na matriz**.',
      ],
      dica: 'A filial continua vendendo sem internet. Os números chegam na matriz quando a internet voltar.',
    }, {
      titulo: 'Ver todas as lojas', foto: 'lojas',
      passos: [
        'No menu da matriz, abra **Lojas** e escolha o período.',
        'Veja quanto todas venderam juntas.',
        'Toque em uma loja para ver o que ela vendeu e o estoque dela.',
      ],
    }],
  },
  {
    id: 'computadores', grupo: 'Para quem cuida', nome: 'Computador da gerência', icone: 'computador', papel: 'gestor', tela: 'ajustes/computadores',
    resumo: 'Coloque outro computador para a gerência ou para um segundo caixa.',
    busca: 'terminal retaguarda escritório segundo caixa outro computador rede instalar endereço cadastro da loja',
    partes: [{
      titulo: 'Escolher para que ele serve', foto: 'computadores',
      passos: [
        'Para vender e cuidar do restaurante, escolha **Vendas e gerência**.',
        'Para usar só no escritório, escolha **Só retaguarda**. As telas de venda somem deste computador.',
        'Para colocar outro computador, siga os passos do lado. Ele precisa estar na mesma rede.',
      ],
      dica: 'O computador principal precisa ficar ligado. Os outros usam os dados que estão nele.',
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
    resumo: 'Cada bairro tem a sua taxa, fixa ou pela distância. O delivery soma sozinho.',
    busca: 'bairro frete entrega grátis mapa cidade km quilometragem distância faixa',
    partes: [{
      titulo: 'Bairro e valor', foto: 'bairros',
      passos: [
        'Toque em **Trazer da cidade** para colocar vários bairros de uma vez. Precisa de internet só nessa hora.',
        'Falta algum? Toque em **Novo bairro**.',
        'Para mudar uma taxa, digite o valor novo na lista.',
        'Salve no botão de baixo.',
      ],
      dica: 'Entrega em mais de uma cidade? Na mesma janela, toque em **Outra cidade**. Entrega grátis? Digite 0 na taxa.',
    }, {
      titulo: 'Uma taxa para os bairros até X km',
      passos: [
        'Em **Até (km)**, digite a distância. Exemplo: 2,5. Ficam na lista só os bairros até lá.',
        'Toque em **Pôr taxa**, digite o valor e confirme.',
        'Para os seguintes, preencha também **De (km)**. Exemplo: de 2,5 até 5.',
      ],
      dica: 'Aqui a distância vai até o meio do bairro, e o bairro todo paga o mesmo. Para a taxa mudar conforme o endereço do cliente, use **Taxa por km**.',
    }, {
      titulo: 'Cobrar por quilometragem',
      passos: [
        'Toque em **Taxa por km**. Se o programa ainda não sabe onde fica o restaurante, ele pede o endereço.',
        'Preencha as faixas: até quantos km e quanto custa. Depois, a taxa para mais longe que isso.',
        'Marque os bairros que cobram assim. Os outros continuam com a taxa fixa.',
        'No **Delivery** e no **Cardápio online**, a taxa sai pelo endereço do cliente.',
      ],
      dica: 'A distância é em linha reta, menor que o caminho pelas ruas. Endereço que não está no mapa paga a taxa do bairro.',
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
