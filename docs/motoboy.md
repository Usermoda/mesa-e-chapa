# Aplicativo do motoboy

É o mesmo aplicativo do garçom. O que muda é o usuário: quem entra como **Motoboy** vê só as entregas.

## Preparar (uma vez)

1. **Ajustes > Usuários > Cadastrar um usuário**, tipo **Motoboy**.
2. **Ajustes > Mapa das entregas**: preencha o endereço do restaurante, escolha a cidade e toque em **Baixar o mapa desta cidade**. Precisa de internet só nessa hora. Entrega em mais de uma cidade? Baixe o mapa de cada uma. A primeira é a do restaurante.

## Usar

1. O motoboy vê os pedidos, do mais perto ao mais longe, e marca os que vai levar. Com **Escanear**, ele marca lendo o código no fim da comanda, uma atrás da outra.
2. **Sair com os pedidos** registra a hora da saída e monta a rota: primeiro o endereço mais perto do restaurante, depois o mais perto desse, e assim por diante. Ele pode mudar a ordem com **Ir agora**.
3. Cada entrega abre no **Google Maps** ou no **Waze**. **Ver a rota inteira** abre até 4 entregas por vez, que é o limite do Google Maps no celular.
4. Na porta, toca em **Cheguei** e depois em **Entreguei**. A tela mostra quanto cobrar, em que forma e o troco, como está no pedido. Se o cliente mudou na hora, toca em **Pagou de outro jeito**. Se não conseguiu entregar, toca em **Não deu**.
5. Com a conexão de volta, tudo vai sozinho para o caixa. Pedido já pago fecha na hora. O que ele recebeu aparece em **Entregas**, na coluna **Entregues**, com **Falta receber do motoboy**, e fecha quando o caixa recebe. Ali também aparecem os horários de saída, chegada e entrega.

## Escanear a comanda

O código é um link do próprio programa com o número interno do pedido, que nunca se repete (`<endereço>/#levar-123`), sem dados do cliente. As comandas impressas até a versão 0.6.0, com o texto `MC-PEDIDO:123`, continuam valendo. A imagem é lida no próprio celular e não é guardada nem enviada. Sempre dá para digitar o número que está no título da comanda: se houver um pedido antigo com o mesmo número, vale o da sequência de agora, e a tela avisa.

| Onde | Como lê |
|---|---|
| Aplicativo (APK) | Câmera ao vivo. O Android pede a permissão na primeira vez |
| Navegador em `https` (pela internet) | Câmera ao vivo |
| Câmera comum do celular | Abre o programa no navegador com o pedido marcado. Se ele ainda não entrou, no Android aparece também **Abrir no aplicativo**. Sem o endereço da internet ligado, só funciona no Wi-Fi do restaurante |
| Navegador na rede do restaurante (`http`) | O navegador só libera a câmera ao vivo em `https`. A tela oferece o aplicativo; sem ele, a câmera do próprio celular lê o código e abre o pedido marcado, ou ele tira uma foto |
| iPhone | Não há aplicativo. Pelo endereço da internet, câmera ao vivo. Na rede do restaurante, foto ou número. O atalho da tela de início e o Safari têm entradas separadas, então a câmera do celular abre fora do atalho |

O aplicativo instalado antes da versão 0.6 não tem a câmera: baixe de novo em **Ajustes > Celulares**.

## Bairros e taxas

Em **Ajustes > Bairros e taxas**, **Trazer da cidade** cadastra os bairros da cidade do mapa, todos com a mesma taxa para começar. Depois é só mudar os valores na lista e salvar de uma vez. Os bairros que já existem não mudam. A busca também acha o bairro pelo nome da rua.

**Mais de uma cidade:** na mesma janela, **Outra cidade** baixa mais um mapa. O bairro de outra cidade aparece com o nome dela ("Centro, Canoas") no pedido, no papel e na rota, e tem a própria taxa. A lista de taxas mostra todas as cidades ou só uma. Tirar uma cidade, em **Mapa das entregas**, tira também os bairros dela, menos os que têm cliente cadastrado.

**Taxa por quilometragem:** em **Taxa por km**, crie as faixas ("até 3 km, R$ 5,00") e marque os bairros que cobram assim. Os outros continuam com a taxa fixa.

- A distância vai do restaurante até o endereço do cliente, **em linha reta**, arredondada para 0,1 km. Pelas ruas o caminho é maior.
- A conta é feita no computador do restaurante, com o mapa do IBGE. O endereço do cliente não é enviado a nenhum serviço.
- Se só o bairro for achado, vale a distância até o meio dele. Se nada for achado, vale a taxa do bairro. A venda nunca trava.
- O valor cobrado fica gravado no pedido: mudar as faixas depois não muda pedidos antigos.
- Na lista, **De (km)** e **Até (km)** mostram só os bairros naquela distância, medida até o meio de cada um. **Pôr taxa** muda de uma vez todos os que aparecem: "até 2,5 km, R$ 5,00". Sem filtro, o mesmo botão se chama **Mudar vários**.

**Bairro pela rua:** ao digitar a rua no endereço do cliente, o bairro e a taxa são preenchidos. Serve escrever sem acento, abreviado, só um pedaço ou com uma letra errada. Se a rua passa por mais de um bairro, o número ajuda; se ainda houver dúvida, a tela mostra as opções em vez de escolher. O bairro que a pessoa escolheu não muda sozinho.

Os nomes vêm do IBGE sem acento. O programa corrige as palavras mais comuns; as outras podem ser corrigidas no lápis. Mapa baixado antes da versão 0.6 precisa ser baixado de novo, e a própria tela oferece.

## Na rua, sem conexão

O celular guarda a lista de pedidos da última conexão, a rota e cada toque, com a hora. **Sair, chegar e entregar funcionam sem conexão.** Pedido novo só aparece quando a conexão volta.

- Os toques são enviados na ordem em que aconteceram. Se a resposta se perder, o celular manda de novo e nada é contado duas vezes.
- A hora gravada é a do toque, não a do envio, mesmo se o relógio do celular estiver errado.
- Sem conexão, dois motoboys podem marcar o mesmo pedido. Vale o que chegar primeiro ao caixa; o outro recebe um aviso, que fica na tela até ele tocar em **Entendi**.

| | Aplicativo (APK) | Navegador |
|---|---|---|
| Continuar a rota com a tela aberta | Sim | Sim |
| Sair, chegar e entregar sem conexão | Sim | Sim |
| Fechar e abrir de novo na rua | Sim | **Não.** O que foi marcado não se perde, mas a tela só volta no Wi-Fi |
| Abrir o Google Maps, o Waze e ligar | Sim | Sim |

O navegador só guarda uma página para abrir sem conexão quando o endereço é HTTPS, e na rede do restaurante usamos HTTP. Para motoboy, prefira o APK.

## De onde vem a posição dos endereços

Do [CNEFE](https://ftp.ibge.gov.br/Cadastro_Nacional_de_Enderecos_para_Fins_Estatisticos/Censo_Demografico_2022/Arquivos_CNEFE/), o cadastro de endereços do Censo 2022, do IBGE. Cada cidade é um arquivo (`mapa.db` e `mapa-<código>.db`), ao lado do banco, e não entra na cópia de segurança: num computador novo, baixe de novo.

- **Nenhum endereço de cliente é enviado para montar a rota.** A conta é feita no computador do restaurante.
- **O Google Maps e o Waze recebem o endereço quando o motoboy toca no botão.** Só rua, número, bairro e cidade: nunca nome, telefone ou complemento.
- A distância é em linha reta. Rio, viaduto e mão única não entram na conta: o caminho de verdade é o do aplicativo de mapa.
- Rua nova ou escrita muito diferente pode não ser achada. O pedido fica no fim da rota, com um aviso, e a entrega segue normal.

## O que fica no celular

- Dos pedidos que ele **escolheu levar** ou que estão na rota: nome, telefone, endereço, itens, recado e quanto cobrar.
- Dos outros pedidos **esperando entrega**: só o endereço, o bairro e quanto cobrar.

Se ele fechar o aplicativo, abrir sem conexão e só então escolher um pedido, a entrega funciona, mas o nome, o telefone e os itens aparecem quando a conexão voltar.

Cada pedido sai do celular quando a entrega é marcada, quando outro motoboy leva (na próxima conexão) ou quando ele sai da conta. O que sobrar sai na primeira vez que o aplicativo abrir depois de 24 horas da saída, ou do pedido se ele não saiu. Com o aplicativo fechado não há como apagar.

## Para quem for programar

Tudo o que o celular manda passa por `api()`, em `telas/base.js`: é o único lugar com o endereço do servidor. O envio não depende da rede local, então vale igual quando o sistema abrir pela internet.
