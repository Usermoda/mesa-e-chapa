# Testar online, de graça

O **GitHub Codespaces** é um computador na nuvem, dentro da sua conta do GitHub. Ele liga o programa com um restaurante inventado e dá um endereço `https` para abrir o cardápio online em qualquer celular. Serve para **testar**: nunca coloque dados de clientes de verdade.

## Antes da primeira vez
Em [github.com/settings/codespaces](https://github.com/settings/codespaces), mude **Default idle timeout** para `120`. É quanto tempo ele espera sem uso antes de desligar. O padrão é 30 minutos.

## Ligar
1. Abra [codespaces.new/Usermoda/mesa-e-chapa](https://codespaces.new/Usermoda/mesa-e-chapa?quickstart=1) e confirme. A primeira vez demora alguns minutos.
2. Espere o terminal, embaixo, mostrar **MESA E CHAPA NO AR**, com os endereços, os usuários e as senhas.
3. Se ele avisar que falta um passo, abra a aba **PORTS**, clique com o botão direito na `8091` e escolha **Port Visibility > Public**.

| Endereço | Quem abre |
|---|---|
| Final `-8091`: cardápio dos clientes | Qualquer pessoa com o link |
| Final `-8090`: caixa, garçom, motoboy e ajustes | Só quem entra com a sua conta do GitHub, e depois com usuário e senha |

**Não deixe a 8090 pública.** As senhas são sorteadas na primeira vez e não ficam no código.

## Desligar e voltar
Para não gastar as horas à toa, desligue em [github.com/codespaces](https://github.com/codespaces): nos três pontinhos, **Stop codespace**. Para voltar, abra o mesmo da lista. Os pedidos, os produtos e as senhas continuam lá, e o endereço é o mesmo. Ao ligar, ele pega sozinho a versão mais nova do programa.

## Comandos, no terminal
```
npm run online                    # mostra de novo os endereços e as senhas
npm run online -- --reiniciar     # desliga e liga, com a versão mais nova
npm run online -- --zerar         # apaga tudo e começa outra vez, com senhas novas
```

## Limites da conta gratuita
Conferidos em 29/12/2026 na [página de cobrança](https://docs.github.com/en/billing/concepts/product-billing/github-codespaces) e na de [funcionamento](https://docs.github.com/en/codespaces/about-codespaces/understanding-the-codespace-lifecycle).

- 120 horas de processador por mês. Esta máquina usa 2 processadores, então dá **60 horas ligada por mês**, e 15 GB guardados.
- Sem cartão cadastrado, ao acabar ele só para até o mês seguinte. Não cobra.
- Desliga depois de um tempo sem uso e, no máximo, depois de 12 horas.
- **Parado por 30 dias, é apagado com tudo dentro.** Abrir antes disso recomeça a contagem.

## O que não dá para testar aqui
Impressora, instalador do Windows e atualização automática. O mapa das ruas vem vazio: baixe a cidade em **Ajustes**, como num restaurante de verdade.
