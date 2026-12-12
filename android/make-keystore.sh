#!/usr/bin/env bash
# 生成一次性的 APK 签名密钥。这个文件丢了就无法给已安装的 App 出更新版，
# 必须自行备份；不要提交到任何仓库。
set -euo pipefail

KS_DIR="${KS_DIR:-C:/Users/hygg1/.keystores}"
KS="$KS_DIR/lottery-insight.jks"
JDK="${JAVA_HOME:-C:/Users/hygg1/tools/jdk17}"

mkdir -p "$KS_DIR"
[ -f "$KS" ] && { echo "已存在：$KS（不覆盖）"; exit 0; }

PW="$(head -c 64 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 24)"
printf '%s' "$PW" > "$KS_DIR/store-pass.txt"
printf '%s' "$PW" > "$KS_DIR/key-pass.txt"

"$JDK/bin/keytool.exe" -genkeypair -keystore "$KS" -alias lottery \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -storepass "$PW" -keypass "$PW" \
  -dname "CN=Lottery Insight, O=Personal, C=CN"

cat > "$KS_DIR/说明.txt" <<'EOF'
lottery-insight.jks      APK 签名密钥
store-pass.txt           密钥库密码
key-pass.txt             密钥密码（与上面相同）

这个目录必须备份。更换或丢失密钥后，手机上已安装的版本无法覆盖升级，
只能先卸载再装新包（本机收藏的号码会一起丢失）。

生成与使用仅在本机，请勿上传到任何仓库或网盘。
EOF

echo "已生成 $KS"
