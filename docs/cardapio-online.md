# Cardápio online

O cliente abre um endereço no celular, escolhe, diz onde entregar e envia. O pedido aparece em **Entregas**, na coluna **Novos**, e paga na entrega ou ao buscar. O pagamento pela internet ainda não existe: veja o [estudo](pagamento-online.md).

A página do cliente fica **separada** do sistema do restaurante, em outra porta deste computador (`8091`). Por ela não dá para chegar no caixa, nos ajustes nem no login. Ela vem **desligada**.

> Ainda não foi testado com um túnel de verdade do Cloudflare. Faça o teste do fim desta página antes de divulgar.

## Ligar
1. Em **Ajustes > Cardápio online**, preencha o horário, os prazos e o WhatsApp. Marque **Cardápio online ligado** e salve.
   - Em **Ajustes > Cadastro da loja**, preencha CNPJ, razão social, endereço e telefone. Eles aparecem no fim do cardápio e em Privacidade (Decreto 7.962/2013). Se a razão social terminar com o CPF do dono, o CPF não aparece.
   - Vende bebida alcoólica? Abra cada produto em **Ajustes > Cardápio** e marque **É bebida alcoólica?**. Ele sai do cardápio online e continua no caixa, nas mesas e no delivery. O programa ainda não confere a idade de quem compra pela internet, como pede o Decreto 12.880/2026. Nenhum produto vem marcado: quem marca é o restaurante.
2. Confira os bairros e as taxas em **Ajustes > Bairros e taxas**. Só dá para pedir nos bairros cadastrados.
3. Em **Ajustes > Cardápio**, escreva a descrição dos produtos. Dá para esconder um produto só do cardápio online.
4. Crie o endereço dos clientes, como mostra a próxima parte.

## Criar o endereço dos clientes
Precisa do túnel do Cloudflare já criado: veja [usar pela internet](internet.md).

1. No túnel do restaurante, toque de novo em **Add route > Published application**.
2. Em **Hostname**, escolha um endereço diferente do usado pela equipe, como `cardapio.seurestaurante.com.br`.
3. Em **Service URL**, coloque `http://localhost:8091`.
4. No programa, como Admin, digite o endereço em **Ajustes > Cardápio online** e toque em **Testar e ligar**. Se ele levar para as telas internas, o programa avisa e não liga.

## Divulgar
Com o endereço ligado, **Ajustes > Cardápio online > Divulgar o cardápio** tem:
- **Cartaz em folha A4:** nome do restaurante, uma chamada curta que você escreve e o código. Imprime pelo computador.
- **Na impressora do caixa:** o mesmo código em papel pequeno, para o balcão e as embalagens.
- **Mensagem para o WhatsApp:** um texto pronto, que você pode mudar. O link entra sozinho no fim. Dá para copiar ou abrir direto no WhatsApp.

O mesmo código também abre o restaurante no [aplicativo do cliente](aplicativo-cliente.md), que ainda não está nas lojas.

## Cardápio em PDF
Em **Ajustes > Cardápio online > Cardápio em PDF**, o botão baixa um arquivo para mandar no WhatsApp. Funciona mesmo com o cardápio online desligado.

- Entra o mesmo que o cliente vê na página: produto em falta, sem estoque ou escondido fica de fora. As opções que custam a mais aparecem como **Adicionais**.
- A folha tem o formato da tela do celular, para ler sem dar zoom. A data fica no alto.
- O arquivo é uma foto do momento: mudou o preço, baixe de novo.
- Só o programa instalado no computador faz o PDF. O celular da equipe pede para ele, pelo navegador. O aplicativo Android não baixa arquivos.

## Os dois endereços
| Endereço | Para que serve |
|---|---|
| Pela internet, `https://cardapio.seurestaurante.com.br` | É o que você divulga. Abre em qualquer lugar |
| Pelo Wi-Fi, `http://IP-do-computador:8091` | Testar no celular e atender quem está na loja. Fora do restaurante não abre |

Pelo Wi-Fi também só existe a página do cliente: caixa, ajustes e login não abrem nela. Se o celular não abrir, em **Abrir no celular** toque em **Liberar no Windows**. Quem já tinha liberado os celulares numa versão antiga precisa liberar de novo, por causa da porta nova. O endereço do Wi-Fi não tem o cadeado (https), então use o da internet para divulgar.

## No dia a dia
| Situação | O que acontece |
|---|---|
| Chega um pedido | O computador toca até alguém aceitar. Nada sai na cozinha antes disso |
| Aceitar | Imprime na cozinha, cadastra o cliente com o endereço e avisa na página dele |
| O motoboy confirma a entrega | O cliente já vê **Entregue**. No caixa, o pedido continua aberto até receber o dinheiro |
| Recusar | O cliente vê o motivo. O estoque e o cupom voltam |
| Pausar | O cliente vê o cardápio, mas não pede. Volta sozinho na próxima abertura |
| Fora do horário | O cliente vê quando abre e pode deixar o pedido montado |
| Preço ou produto mudou no meio | O pedido não entra. O cliente vê o valor novo e confirma |

## Avisos para o cliente
Depois de pedir, a página oferece **Quero receber avisos**. Quem aceita recebe no celular, mesmo com a página fechada: pedido aceito, saiu para entrega, entregue ou cancelado. Funciona sozinho, sem nada para configurar, mas só pelo endereço da internet (`https`).

| Celular | Como recebe |
|---|---|
| Android e computador | Toca em **Quero receber avisos** e permite |
| iPhone (iOS 16.4 ou mais novo) | Precisa antes colocar a página na tela de início e abrir pelo ícone. A página ensina |
| Pelo Wi-Fi do restaurante, ou quem não permitiu | A página toca e muda sozinha enquanto estiver aberta |

Para quem não recebe, cada pedido em **Entregas** tem o botão **Avisar no WhatsApp**, com a mensagem pronta e o link para acompanhar. Na retirada, o botão é **Avisar que está pronto**.

O aviso não leva nome, endereço, itens nem motivo. Ele vai fechado pelo serviço do navegador (Google, Apple, Mozilla ou Microsoft), que não lê o texto. O endereço usado para avisar é apagado quando o pedido acaba. Isso é separado de **Quero receber ofertas**: aqui nunca vai propaganda.

> Ainda não foi testado num iPhone nem num Android de verdade.

## Ícone no celular do cliente
Quem coloca o cardápio na tela de início vê o **logo do restaurante** (Ajustes > Restaurante), e ele abre como aplicativo, sem a barra do navegador. Sem logo, o ícone é o hambúrguer do programa na cor do restaurante.

- O ícone é feito sozinho quando um gestor ou o Admin abre o programa, e de novo quando o logo ou a cor mudam.
- **No iPhone, quem já tinha o atalho precisa apagar e adicionar de novo.** O iPhone guarda o ícone e o jeito de abrir do dia em que o atalho foi criado.
- Até a versão 0.7.1 a página não tinha ícone: o iPhone mostrava só a primeira letra do nome.

Para adicionar no iPhone: abra o cardápio no **Safari**, toque em **Compartilhar** (o quadrado com a seta), depois em **Adicionar à Tela de Início** e **Adicionar**. Se aparecer a opção **Abrir como App da Web**, deixe ligada.

## Com o computador desligado
Os pedidos dependem deste computador ligado e com internet. Quem já abriu a página antes vê o horário e o WhatsApp. Quem abre pela primeira vez vê um erro do Cloudflare.

Para trocar esse erro por uma página com o seu horário, é opcional: em **Ajustes > Cardápio online > Quando o computador está desligado**, copie o código e cole num **Worker** da sua conta do Cloudflare, com uma rota para `cardapio.seurestaurante.com.br/*`. Mudou o horário, cole de novo.

## Dados das pessoas
- No celular do cliente ficam o endereço, a sacola e a lista de pedidos dele, e um código sorteado que só reconhece aquele celular.
- No restaurante, o cliente só entra no cadastro quando o pedido é aceito. Pedido recusado perde nome, telefone e endereço depois de 7 dias.
- A página de acompanhar não mostra nome, telefone nem endereço.
- A caixa **Quero receber ofertas** vem desmarcada. Só quem marca pode aparecer em Fidelidade, Quem chamar.
- O cliente apaga os dados sozinho em **Meus pedidos > Apagar meus dados**. As vendas ficam, sem o nome.
- Os dados passam pela rede do Cloudflare no caminho.

## Limites contra pedido de brincadeira
Dois pedidos esperando por celular e por telefone, 8 por hora em cada celular, 20 por hora em cada internet e 60 esperando no total. Há limite também para testar cupons e procurar ruas. Os números ficam em `servidor/pedidos-online.js` e `servidor/publico.js`.

## Teste antes de divulgar
1. Com o celular **fora do Wi-Fi**, abra o endereço e faça um pedido.
2. Confira se o computador tocou, aceite, e veja a página mudar no celular.
3. Coloque `/api/ajustes` no fim do endereço: precisa aparecer "Não encontrado".
4. Desligue o túnel no meio de um pedido e tente enviar. Ligue de novo e envie: tem que entrar um pedido só.

## Onde está no código
| Arquivo | O que faz |
|---|---|
| `servidor/publico.js` | A porta dos clientes e a lista do que ela pode entregar |
| `servidor/pedidos-online.js` | Pedido, limites, acompanhamento, cupom e dados pessoais |
| `servidor/cardapio-pdf.js`, `electron/pdf.js` | O cardápio em PDF: a folha e o arquivo |
| `servidor/horarios.js` | Aberto ou fechado, e quando abre |
| `telas/publico/` | As páginas do cliente |
| `telas/paginas/ajustes/online.js` | A tela de ajustes |
