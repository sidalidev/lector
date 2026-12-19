#!/bin/bash
# Publie la version Mac de Lector sur le flux de mise à jour (lector.sidali.dev/releases).
# Usage : bash deploy/publier-mac.sh 2.4.1, après un build notarisé (LECTOR_RELEASE=1 npm run dist).
set -euo pipefail
V="$1"
cd ~/Dev/Lector-oss/release
ZIP="Lector-$V-universal-mac.zip"; DMG="Lector-$V-universal.dmg"
for f in "$ZIP" "$DMG" "$ZIP.blockmap" "$DMG.blockmap" latest-mac.yml; do test -f "$f" || { echo "manque $f"; exit 1; }; done
grep -q "^version: $V$" latest-mac.yml || { echo "latest-mac.yml n'est pas en $V"; exit 1; }
spctl -a -vv mac-universal/Lector.app 2>&1 | grep -q "Notarized Developer ID" || { echo "app non notarisée"; exit 1; }
xcrun stapler validate mac-universal/Lector.app >/dev/null || { echo "ticket de notarisation absent"; exit 1; }
TMPYML=$(mktemp)
sed -e "s#$ZIP#Lector.zip#g" -e "s#$DMG#Lector.dmg#g" latest-mac.yml > "$TMPYML"
VPS=sid@dockerbop.fr; R=/home/sid/apps/lector/releases; A=/home/sid/apps/lector/releases-anciennes
ssh "$VPS" "mkdir -p $A/mac-avant-$V && cp -n $R/Lector.zip $R/Lector.dmg $R/latest-mac.yml $A/mac-avant-$V/ 2>/dev/null || true"
scp -q "$ZIP" "$VPS:$R/Lector.zip.tmp"
scp -q "$ZIP.blockmap" "$VPS:$R/Lector.zip.blockmap.tmp"
scp -q "$DMG" "$VPS:$R/Lector.dmg.tmp"
scp -q "$DMG.blockmap" "$VPS:$R/Lector.dmg.blockmap.tmp"
scp -q "$TMPYML" "$VPS:$R/latest-mac.yml.tmp"
# Les fichiers d'abord, le manifeste en dernier : un client ne voit jamais un manifeste sans son paquet.
ssh "$VPS" "cd $R && chmod 644 *.tmp && mv Lector.zip.tmp Lector.zip && mv Lector.zip.blockmap.tmp Lector.zip.blockmap && mv Lector.dmg.tmp Lector.dmg && mv Lector.dmg.blockmap.tmp Lector.dmg.blockmap && mv latest-mac.yml.tmp latest-mac.yml"
rm -f "$TMPYML"
echo "--- en ligne :"
curl -s https://lector.sidali.dev/releases/latest-mac.yml | head -3
ATTENDU=$(awk '/^sha512:/{print $2}' latest-mac.yml)
SERVI=$(ssh "$VPS" "openssl dgst -sha512 -binary $R/Lector.zip | base64 -w0")
[ "$ATTENDU" = "$SERVI" ] && echo "sha512 du zip servi : OK" || { echo "sha512 différent !"; exit 1; }
curl -sI https://lector.sidali.dev/download/Lector.dmg | grep -i -E "^HTTP|content-length"
