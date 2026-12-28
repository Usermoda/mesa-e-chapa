#!/bin/sh
# Refaz os ícones do Android 7 a partir de build/icon.png. Precisa do ImageMagick.
# Se o desenho mudar, copie também os traços para app/src/main/res/drawable/icone_frente.xml.
set -e
cd "$(dirname "$0")"
for par in mdpi:48 hdpi:72 xhdpi:96 xxhdpi:144 xxxhdpi:192; do
  pasta="app/src/main/res/mipmap-${par%%:*}"
  lado="${par##*:}"
  mkdir -p "$pasta"
  convert ../build/icon.png -resize "${lado}x${lado}" -strip "$pasta/ic_launcher.png"
done
