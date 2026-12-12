#!/usr/bin/env bash
# 手工构建 APK：不依赖 Gradle / Node，只用 JDK + Android SDK build-tools
# 用法：bash android/build.sh
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
SDK="${ANDROID_SDK_ROOT:-C:/Users/hygg1/tools/android-sdk}"
JDK="${JAVA_HOME:-C:/Users/hygg1/tools/jdk17}"
BT="$SDK/build-tools/34.0.0"
PLATFORM="$SDK/platforms/android-34/android.jar"
OUT="$HERE/build"
OUTW="$(cygpath -m "$OUT")"
APP="$HERE/app"
KS="${KEYSTORE:-C:/Users/hygg1/.keystores/lottery-insight.jks}"

for f in "$BT/aapt2.exe" "$BT/zipalign.exe" "$BT/lib/d8.jar" "$PLATFORM" "$JDK/bin/javac.exe"; do
  [ -f "$f" ] || { echo "缺少构建工具：$f"; exit 1; }
done
[ -f "$KS" ] || { echo "缺少签名文件：$KS（先运行 bash android/make-keystore.sh）"; exit 1; }

echo "== 1/7 打包站点资源到 assets =="
rm -rf "$APP/assets/www"
mkdir -p "$APP/assets/www/data"
cp "$ROOT/index.html" "$ROOT/manifest.webmanifest" "$ROOT/sw.js" "$APP/assets/www/"
cp -r "$ROOT/assets" "$APP/assets/www/assets"
cp "$ROOT/data/draws.js" "$APP/assets/www/data/"
echo "   内置数据 $(wc -c < "$APP/assets/www/data/draws.js") 字节"

echo "== 2/7 编译资源 =="
rm -rf "$OUT"
mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex"
"$BT/aapt2.exe" compile --dir "$APP/res" -o "$OUT/res.zip"
"$BT/aapt2.exe" link -o "$OUT/unsigned.apk" -I "$PLATFORM" \
  --manifest "$APP/AndroidManifest.xml" \
  --min-sdk-version 24 --target-sdk-version 34 \
  --version-code "${VERSION_CODE:-1}" --version-name "${VERSION_NAME:-1.0}" \
  --java "$OUT/gen" -A "$APP/assets" "$OUT/res.zip"

echo "== 2.5/7 修正 assets 路径分隔符 =="
powershell -NoProfile -ExecutionPolicy Bypass -File "$HERE/normalize-assets.ps1" -Apk "$OUTW/unsigned.apk"

echo "== 3/7 编译 Java =="
# shellcheck disable=SC2046
"$JDK/bin/javac.exe" -encoding UTF-8 -source 8 -target 8 -bootclasspath "$PLATFORM" \
  -d "$OUT/classes" $(find "$APP/src" "$OUT/gen" -name '*.java')

echo "== 4/7 转 dex =="
# shellcheck disable=SC2046
"$JDK/bin/java.exe" -cp "$BT/lib/d8.jar" com.android.tools.r8.D8 \
  --lib "$PLATFORM" --min-api 24 --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')

echo "== 5/7 写入 classes.dex =="
powershell -NoProfile -ExecutionPolicy Bypass -Command "
Add-Type -AssemblyName System.IO.Compression.FileSystem;
\$z=[System.IO.Compression.ZipFile]::Open('$OUTW/unsigned.apk','Update');
if(\$z.GetEntry('classes.dex')){ \$z.Dispose(); throw 'classes.dex 已存在' }
[void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(\$z,'$OUTW/dex/classes.dex','classes.dex',[System.IO.Compression.CompressionLevel]::NoCompression);
\$z.Dispose()"

echo "== 6/7 对齐 =="
"$BT/zipalign.exe" -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"

echo "== 7/7 签名 =="
"$JDK/bin/java.exe" -jar "$BT/lib/apksigner.jar" sign \
  --ks "$KS" --ks-key-alias lottery \
  --ks-pass "file:$(dirname "$KS")/store-pass.txt" \
  --key-pass "file:$(dirname "$KS")/key-pass.txt" \
  --out "$OUT/lottery-insight.apk" "$OUT/aligned.apk"

"$JDK/bin/java.exe" -jar "$BT/lib/apksigner.jar" verify "$OUT/lottery-insight.apk"
echo "APK: $OUT/lottery-insight.apk ($(wc -c < "$OUT/lottery-insight.apk") 字节)"
