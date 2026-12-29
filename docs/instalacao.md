# Instalação no restaurante

## Antes de ir
- Computador com Windows 10 ou 11 (64 bits), que fique ligado durante o expediente.
- Wi-Fi que alcance as mesas.
- Impressoras já instaladas no Windows (driver do fabricante), ou ligadas na rede com endereço fixo.

## No computador
1. Abra o instalador. O Windows pode mostrar **"O Windows protegeu o computador"**, porque o instalador ainda não tem assinatura digital. Toque em **Mais informações** e **Executar assim mesmo**.
2. Siga os passos: restaurante, senha do Admin, impressoras, cardápio e celulares.
3. **Anote as senhas provisórias** do Vendedor e do Garçom. Cada um cria a sua ao entrar.
4. Em **Ajustes > Impressoras**, imprima um teste em cada impressora. Em **Ajustes > Modelos de impressão**, escolha o que sai em cada papel, onde e de que tamanho.
5. Em **Ajustes > Cópia de segurança**, escolha um pendrive ou pasta e crie uma senha. Sem essa senha, ninguém abre a cópia.
6. Em **Ajustes > Cardápio**, coloque as fotos dos produtos e confira as **Opções** de cada categoria ("Sem cebola", "Sem gelo"). Produto sem foto mostra um desenho.

O programa inicia junto com o Windows e fica sempre ligado: fechar no X só minimiza a janela. Se ele parar, os celulares param também.

## Nos celulares
Aponte a câmera para o código de **Ajustes > Celulares**.
- **Baixar no celular**: instala o aplicativo Android, que vem dentro do programa. Depois toque em **Já instalei, abrir agora** e ele abre ligado ao computador.
- **Usar no navegador**: abre na hora e mostra como deixar o ícone na tela inicial. É o caminho para iPhone.

Se o celular não abrir, use o botão **Liberar no Windows** e confira se a rede está como **Privada**.

## Tipos de usuário
| Tipo | Pode |
|---|---|
| Admin | Tudo |
| Gestor | Vendas, estoque, relatórios, cardápio, cancelamentos |
| Atendente | Caixa, delivery e clientes |
| Garçom | Pedidos nas mesas |

## Onde ficam os dados
Em `%APPDATA%\Mesa e Chapa` (arquivo `restaurante.db`), com cópias diárias na pasta `copias`. Desinstalar o programa não apaga os dados.
