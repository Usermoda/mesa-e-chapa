# Aplicativo do motoboy

É o mesmo aplicativo do garçom. O que muda é o usuário: quem entra como **Motoboy** vê só as entregas.

## Preparar (uma vez)

1. **Ajustes > Usuários > Cadastrar um usuário**, tipo **Motoboy**.
2. **Ajustes > Mapa das entregas**: preencha o endereço do restaurante, escolha a cidade e toque em **Baixar o mapa desta cidade**. Precisa de internet só nessa hora.

## Usar

1. No Wi-Fi do restaurante, o motoboy vê os pedidos, do mais perto ao mais longe, e marca os que vai levar.
2. **Sair com os pedidos** monta a rota: primeiro o endereço mais perto do restaurante, depois o mais perto desse, e assim por diante. Ele pode mudar a ordem com **Ir agora**.
3. Cada entrega abre no **Google Maps** ou no **Waze**. **Ver a rota inteira** abre até 4 entregas por vez, que é o limite do Google Maps no celular.
4. Na porta, toca em **Entreguei** (e diz como o cliente pagou) ou em **Não deu**.
5. De volta ao Wi-Fi, tudo vai sozinho para o caixa. Pedido já pago fecha na hora. O que ele recebeu fecha quando o caixa receber o dinheiro, em **Entregas**.

## Na rua, sem o Wi-Fi

| | Aplicativo (APK) | Navegador |
|---|---|---|
| Continuar a rota com a tela aberta | Sim | Sim |
| Fechar e abrir de novo na rua | Sim | **Não.** O que foi marcado não se perde, mas a tela só volta no Wi-Fi |
| Abrir o Google Maps, o Waze e ligar | Sim | Sim |

O navegador só guarda uma página para abrir sem conexão quando o endereço é HTTPS, e na rede do restaurante usamos HTTP. Para motoboy, prefira o APK.

## De onde vem a posição dos endereços

Do [CNEFE](https://ftp.ibge.gov.br/Cadastro_Nacional_de_Enderecos_para_Fins_Estatisticos/Censo_Demografico_2022/Arquivos_CNEFE/), o cadastro de endereços do Censo 2022, do IBGE. O arquivo da cidade fica em `mapa.db`, ao lado do banco, e não entra na cópia de segurança: num computador novo, baixe de novo.

- **Nenhum endereço de cliente é enviado para montar a rota.** A conta é feita no computador do restaurante.
- **O Google Maps e o Waze recebem o endereço quando o motoboy toca no botão.** Só rua, número, bairro e cidade: nunca nome, telefone ou complemento.
- A distância é em linha reta. Rio, viaduto e mão única não entram na conta: o caminho de verdade é o do aplicativo de mapa.
- Rua nova ou escrita muito diferente pode não ser achada. O pedido fica no fim da rota, com um aviso, e a entrega segue normal.

O nome, o telefone e o endereço ficam no celular só durante a rota: saem quando a entrega é marcada. Se ela não for marcada, saem na primeira vez que o aplicativo abrir depois de 24 horas da saída. Com o aplicativo fechado não há como apagar.
