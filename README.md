# Mesa e Chapa

Sistema simples para restaurantes e lancherias: garçom e motoboy no celular, caixa, delivery, estoque e relatórios.
Tudo funciona **dentro do restaurante**, sem depender da internet. Um computador com Windows guarda os dados e os celulares falam com ele pelo Wi-Fi.

## Instalar

1. Em [Releases](https://github.com/Usermoda/mesa-e-chapa/releases), baixe **Mesa-e-Chapa-Instalador** e abra no computador do caixa.
2. Diga que é o computador principal e siga os 6 passos da tela. O banco de dados já vem junto.
3. No último passo, aponte a câmera do celular para o código. Dá para baixar o aplicativo Android ou usar direto no navegador.

O passo a passo completo está em [docs/instalacao.md](docs/instalacao.md).

## Para programar

Precisa do [Node.js](https://nodejs.org) 22 ou mais novo.

```
npm ci              # baixa o que o projeto usa
npm start           # abre o programa
npm run servidor    # liga só o servidor: abra http://localhost:8090
npm run online      # liga com dados inventados, para testar pela internet
npm run teste       # roda todos os testes
npm run manual      # refaz as fotos e o PDF do manual, depois de mudar uma tela
```

| Pasta | O que tem |
|---|---|
| `servidor/` | Regras e banco de dados (SQLite). Comece por `vendas.js` |
| `telas/` | O que aparece na tela, uma página por arquivo em `telas/paginas/` |
| `electron/` | Programa do Windows: janela, impressora, atualização |
| `android/` | Aplicativo Android da equipe |
| `aplicativo-cliente/` | Aplicativo do cliente, para Android e iPhone |
| `testes/` | Testes automáticos |
| `docs/` | [Como funciona](docs/como-funciona.md), [instalação](docs/instalacao.md), [Android](docs/celular-android.md), [motoboy](docs/motoboy.md), [usar pela internet](docs/internet.md), [testar online de graça](docs/teste-online.md), [cardápio online](docs/cardapio-online.md), [WhatsApp](docs/whatsapp.md), [aplicativo do cliente](docs/aplicativo-cliente.md), [filiais e outros computadores](docs/filiais.md), [pagamento pela internet (estudo)](docs/pagamento-online.md), [publicar versão](docs/publicar-versao.md), [manual e vídeo](docs/manual-e-video.md) |

Todos os direitos reservados. O código está visível, mas não é de uso livre.
