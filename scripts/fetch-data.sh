#!/usr/bin/env bash
# 抓取福彩/体彩官方公开开奖数据 -> data/draws.js
# 依赖：仅 curl（无 python / node / jq）
# 用法：bash scripts/fetch-data.sh [每期条数]
set -u

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT_DIR="$ROOT/data"
OUT="$OUT_DIR/draws.js"
TMP="$(mktemp -d)"
LIMIT="${1:-120}"

UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
CWL="https://www.cwl.gov.cn/cwl_admin/front/cwlkj/search/kjxx/findDrawNotice"
SPT="https://webapi.sporttery.cn/gateway/lottery/getHistoryPageListV1.qry"

mkdir -p "$OUT_DIR"

fetch_cwl() { # $1=本地键名 $2=接口name参数
  local key="$1" api="$2" f="$TMP/$1.json"
  curl -s -m 30 -H "User-Agent: $UA" -H "Referer: https://www.cwl.gov.cn/" \
    "$CWL?name=$api&issueCount=$LIMIT" -o "$f"
  if grep -q '"state":0' "$f" 2>/dev/null && grep -q '"result":\[' "$f" 2>/dev/null; then
    echo "  ok  $key"
  else
    rm -f "$f"; echo "  FAIL $key（接口未返回数据，已跳过）"
  fi
}

fetch_spt() { # $1=本地键名 $2=gameNo
  local key="$1" game="$2" f="$TMP/$1.json"
  curl -s -m 30 -H "User-Agent: $UA" -H "Referer: https://static.sporttery.cn/" \
    "$SPT?gameNo=$game&provinceId=0&pageSize=100&isVerify=1&pageNo=1" -o "$f"
  if grep -q '"success":true' "$f" 2>/dev/null && grep -q '"lotteryDrawNum":"[0-9]' "$f" 2>/dev/null; then
    echo "  ok  $key"
  else
    rm -f "$f"; echo "  FAIL $key（接口未返回数据，已跳过）"
  fi
}

echo "抓取开奖数据（每种 $LIMIT 期）..."
fetch_cwl ssq  ssq;  sleep 3
fetch_cwl qlc  qlc;  sleep 3
fetch_cwl fc3d 3d;   sleep 3
fetch_cwl kl8  kl8;  sleep 3
fetch_spt dlt  85;   sleep 3
fetch_spt pl3  35;   sleep 3
fetch_spt pl5  350133

# 任一彩种抓取失败都不写文件：空数据一旦提交，线上站点会直接变成 0 个彩种
KEYS="ssq qlc fc3d kl8 dlt pl3 pl5"
missing=""
for k in $KEYS; do
  [ -f "$TMP/$k.json" ] || missing="$missing $k"
done
if [ -n "$missing" ]; then
  echo "抓取不完整（缺:$missing），保留原有 $OUT 不覆盖。"
  rm -rf "$TMP"
  exit 1
fi

NEW="$TMP/draws.js"
echo "window.__LOTT_DATA__ = {
  \"generatedAt\": \"$(date '+%Y-%m-%d %H:%M:%S')\",
  \"note\": \"数据源：中国福利彩票官网 cwl.gov.cn、中国体育彩票 webapi.sporttery.cn\",
  \"raw\": {" > "$NEW"

first=1
for k in $KEYS; do
  if [ $first -eq 0 ]; then echo "," >> "$NEW"; fi
  first=0
  printf '    "%s": ' "$k" >> "$NEW"
  tr -d '\n\r' < "$TMP/$k.json" >> "$NEW"
done

echo "
  }
};" >> "$NEW"

# 校验生成的 JS 是否为合法 JSON 结构（用 shell 粗校验括号配平）
opens=$(tr -cd '{' < "$NEW" | wc -c)
closes=$(tr -cd '}' < "$NEW" | wc -c)
if [ "$opens" != "$closes" ]; then
  echo "警告：大括号不配平（$opens/$closes），抓取可能被截断，保留原有 $OUT。"
  rm -rf "$TMP"
  exit 1
fi

mv "$NEW" "$OUT"
echo "已写入 $OUT ($(wc -c < "$OUT") 字节)"
echo "完成。"
rm -rf "$TMP"
