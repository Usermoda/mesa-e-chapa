#!/bin/sh
# Testa as regras de endereço com o Java comum, sem precisar do Android.
set -e
cd "$(dirname "$0")/.."
saida=$(mktemp -d)
javac -encoding UTF-8 -d "$saida" app/src/main/java/br/com/mesaechapa/app/Regras.java app/src/main/java/br/com/mesaechapa/app/Copia.java testes/RegrasTeste.java
java -cp "$saida" br.com.mesaechapa.app.RegrasTeste
rm -r "$saida"
