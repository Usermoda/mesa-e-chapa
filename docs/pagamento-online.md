# Pagamento pela internet (estudo para uma versão futura)

O cardápio online da 0.7 aceita **só pagamento na entrega**. Este estudo compara empresas para quando o cliente puder pagar antes, pela página.

**Requisito: o cliente paga na mesma tela do cardápio, por API, sem sair da página.**

**Recomendação: começar pelo Pix do Mercado Pago.** Cobra 0,99% por Pix, o QR Code aparece dentro da nossa página e a ligação usa uma chave de acesso, sem certificado digital. O cartão também pode ser pago [sem sair da nossa página](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/overview). A InfinitePay não cobra pelo Pix, mas **não atende ao requisito**: ela leva o cliente para a página dela.

## Pix

Taxas lidas em 28/12/2026. A conta usa um pedido de exemplo de R$ 41,00 e um mês com 300 pedidos iguais (R$ 12.300,00).

| Empresa | Taxa por Pix recebido | Num pedido de R$ 41,00 | Em 300 pedidos | Fonte |
|---|---|---|---|---|
| InfinitePay (não atende) | Grátis | R$ 0,00 | R$ 0,00 | [Checkout](https://www.infinitepay.io/checkout) |
| **Mercado Pago** | 0,99% | R$ 0,41 | R$ 121,77 | [Checkout](https://www.mercadopago.com.br/ferramentas-para-vender/check-out) |
| Efí Bank | 1,19% | R$ 0,49 | R$ 146,37 | [Tarifas](https://sejaefi.com.br/tarifas) |
| PagBank | 1,89% | R$ 0,77 | R$ 232,47 | [Checkout](https://pagbank.com.br/para-seu-negocio/online/checkout) |
| Asaas | R$ 1,99 fixo (R$ 0,99 nos 3 primeiros meses) | R$ 1,99 | R$ 597,00 | [Preços e taxas](https://www.asaas.com/precos-e-taxas) |

O **Banco Inter** também tem API de Pix, mas ela [não atende MEI](https://ajuda.inter.co/conta-digital-pessoa-juridica/o-inter-disponibiliza-alguma-api-para-minha-conta-digital-pj), e a página não informa o preço.

## Cartão de crédito à vista

| Empresa | Taxa | Quando o dinheiro cai | Num pedido de R$ 41,00 |
|---|---|---|---|
| Efí Bank | 3,49% | Até 31 dias | R$ 1,43 |
| Mercado Pago | 3,98% | 30 dias | R$ 1,63 |
| Asaas | 2,99% + R$ 0,49 | Conferir: a página não deixa claro | R$ 1,72 |
| InfinitePay (não atende) | [4,20%](https://www.infinitepay.io/taxas) | 1 dia útil | R$ 1,72 |
| PagBank | 3,99% + R$ 0,40 | 30 dias | R$ 2,04 |
| Mercado Pago | 4,98% | Na hora | R$ 2,04 |

No Mercado Pago, um [levantamento de terceiro](https://www.abacatepay.com/blog/taxas-do-mercado-pago) de 17/12/2026 confirma o Pix a 0,99%, mas mostra 2,95% no cartão em 30 dias. Vale o que aparecer na conta do restaurante, em Seu negócio > Custos.

O cartão custa de três a cinco vezes mais que o Pix do Mercado Pago e pode ser contestado pelo dono do cartão. Por isso o Pix vem primeiro.

## O que pesa na ligação com o programa

| Empresa | Onde o cliente paga | O que o restaurante configura | Atenção |
|---|---|---|---|
| Mercado Pago | QR Code e copia e cola na nossa página | Chave Pix na conta e uma chave de acesso | [Pede o e-mail de quem paga](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/payment-integration/websites/pix) |
| Efí Bank | QR Code e copia e cola na nossa página | Duas chaves e um [certificado digital](https://dev.efipay.com.br/en/docs/api-pix/credenciais/) em arquivo | Mais difícil para quem não é técnico |
| InfinitePay | [Página da InfinitePay](https://www.infinitepay.io/blog/integracao-infinitepay) | Só o nome de usuário | Sem ambiente de teste e sem devolução pelo programa |

As ligações do PagBank e do Asaas não foram estudadas, porque o Pix deles custa mais.

## Como ficaria no programa

1. O cliente escolhe Pix e o servidor cria a cobrança com o valor calculado no banco, nunca com o valor vindo da página.
2. Na mesma tela aparecem o QR Code e o botão de copiar. O cliente paga no aplicativo do banco e, quando volta, a tela já mostra o pedido confirmado. A validade mínima no Mercado Pago é de 30 minutos.
3. O computador do restaurante **pergunta** ao Mercado Pago se foi pago, a cada poucos segundos. Assim não depende de um aviso chegar pelo túnel.
4. Só depois de pago o pedido toca em Entregas. O banco já tem a coluna `pago_online`, usada hoje pelos pedidos de aplicativos.
5. Se o restaurante recusar, o programa pede a [devolução](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/payment-management/refunds-cancellations). Ela precisa de saldo na conta e pode ser feita em até 180 dias.

O dinheiro vai direto para a conta do restaurante. A chave de acesso fica cifrada pelo Windows, como as das integrações, e nunca vai para a página do cliente.

Para o cartão, o formulário fica na nossa página, mas usa um componente do Mercado Pago. Os dados do cartão não podem passar pelo computador do restaurante nem ser guardados nele. Será preciso liberar esse componente nas proteções da página, que hoje só aceitam arquivos do próprio programa.

## Falta confirmar antes de programar

- Se MEI e pessoa física têm a mesma taxa no Mercado Pago.
- Se a taxa volta quando o pagamento é devolvido.
- Quem abre a conta e quem gera a chave em cada restaurante.
- O e-mail do cliente é mais um dado pessoal: pedir só de quem paga pela página e citar o Mercado Pago no aviso de privacidade.
- As taxas de novo, porque mudam sem aviso.
