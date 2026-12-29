# Aplicativos: iFood, 99Food e Zé Delivery

Conferido na documentação oficial em 29/12/2026. **Nada foi testado com uma credencial de verdade**, só com servidores de mentira (`testes/copiar-cardapio.test.js` e `testes/servidor.test.js`).

## Situação de cada um
| Aplicativo | Receber pedidos | Copiar o cardápio | O que falta |
|---|---|---|---|
| iFood | Programado | Programado | Credencial e homologação |
| 99Food | Programado | Programado | Credencial e homologação |
| Zé Delivery | Em espera, só guarda os dados | Não | Saber como a empresa libera o acesso, e programar |
| Planilha | Não se aplica | Funciona hoje | Nada |

Cada aplicativo é um módulo que pode ser vendido separado. Quem responde se o restaurante tem o módulo é `temModulo(nome)`, em `servidor/licenca.js`, com os nomes `ifood`, `99food`, `ze_delivery` e `uber`. Hoje ele sempre diz que sim. Ele é consultado ao ligar, ao receber pedido **novo** e ao copiar o cardápio. Pedido que já entrou vai até o fim.

## Copiar o cardápio
1. `POST /api/copiar-cardapio/ler/:origem` busca e mostra. Não grava nada. A leitura fica na memória por 30 minutos.
2. `POST /api/copiar-cardapio/:leitura` grava só os produtos marcados.
3. A tela busca as fotos uma por uma, diminui e guarda pelo caminho normal.

Regras de `servidor/copiar-cardapio.js`:
- Nada é apagado aqui, e nada é mudado no aplicativo.
- O produto já existe quando bate o código, ou o nome na mesma categoria, ou o nome que não se repete. Ele vem desmarcado. Se for marcado, mudam o preço, a descrição e as opções.
- Produto que vem da matriz não muda.
- Pizza não é copiada, porque tem tamanho, massa e sabor.
- Escolha obrigatória vira opção comum, com um aviso na tela.
- Produto sem preço entra como "em falta".
- Item em promoção no iFood entra com o preço cheio.

**Planilha:** a primeira linha tem os nomes das colunas Categoria, Produto, Preço, Descrição, Código e Opções. Só Produto e Preço são obrigatórios. Em Opções, use `Sem cebola | Bacon extra=5,00`.

Ler a página pública do iFood por fora da API foi descartado: não é um caminho oferecido por eles.

## iFood
Documentação: https://developer.ifood.com.br

- Catálogo (v2.0): `GET /catalog/v2.0/merchants/{loja}/catalogs`, depois `/catalogs/{id}/categories` e `/categories/{id}/items`.
- Vale o preço do contexto `DEFAULT`, que é o da entrega.
- **Não confirmado:** a documentação só mostra o fim do endereço da foto. O começo usado em `fotoIfood` é uma suposição. Se estiver errado, os produtos vêm sem foto e a tela avisa.

Para conseguir o acesso:
1. Criar conta profissional (com CNPJ) no portal do desenvolvedor.
2. Criar o aplicativo e testar com a loja de teste.
3. Pedir a homologação: abrir o chamado, preencher a lista do analista e mandar os vídeos.

A homologação do módulo de catálogo também cobra **criar e mudar** itens no iFood. O programa só lê. Pergunte ao iFood se há liberação só para leitura antes de contar com isso.

O programa usa o acesso do tipo centralizado (`client_credentials`). O segredo é da empresa que faz o sistema, então colocar o mesmo segredo no computador de cada cliente é um risco. Para vender a muitos restaurantes, estude o tipo distribuído (`userCode`), em que cada loja autoriza no portal dela.

## 99Food
Documentação: https://developer-food.99app.com

- Pedidos: padrão Open Delivery, em `https://openapi.99food.com/v4/opendelivery`. O Client ID é `AppID_AppShopID`, e o segredo é o App Secret.
- Cardápio: o Open Delivery não deixa ler. Usamos a API própria da 99, com o mesmo segredo: `/v1/auth/authtoken/get` e `/v3/item/item/list`.
- Limites: um pedido de acesso a cada 30 segundos e uma leitura do cardápio por minuto.
- O segredo vai no endereço porque a 99 exige. Nunca registre nem mostre esse endereço.

Para conseguir o acesso: conta de empresa com análise de documentos, aplicativo e loja de teste, homologação e, depois, o aplicativo de produção.

O que ainda falta nos **pedidos** para passar na homologação da 99:
- mandar `eventType` e `fromTime` ao buscar os eventos;
- avisar "pronto para retirar" antes de "saiu para entrega";
- avisar "entregue";
- cancelar com o código do motivo.

## Zé Delivery
Documentação: https://seller-public-api.ze.delivery/docs

Existe API para lojas, parecida com a do iFood: acesso, pedidos, eventos e `GET /merchants/{loja}/menu/items`. A documentação não diz como pedir o Client ID e o Client Secret. É preciso perguntar ao Zé Delivery se ele aceita sistemas novos.

Para ligar um dia, em `servidor/integracoes.js`: tire o `soGuarda` de `ze_delivery` e preencha `base`, `rotas` e `corpoToken`, como nos outros.
