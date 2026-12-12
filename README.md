# 彩票数据台

福彩 / 体彩公开开奖数据的查询、统计分析与回测验证工具。纯静态站点，无后端、无数据库、无第三方依赖。

**本工具只做数据分析，不提供任何购彩、代买、兑奖功能。** 中国大陆自 2015 年起已停止互联网彩票销售，任何声称可以在线投注的渠道都不合规。未满 18 周岁禁止购彩。

## 直接打开

双击 `index.html` 即可，`file://` 下完整可用（脚本用传统 `<script>` 标签而非 ES module，数据以 JS 全局变量而非 fetch 加载，就是为了这个）。

部署到 HTTP 后会自动注册 Service Worker，可「添加到主屏幕」当 App 用。

## 目录

```
index.html              入口
assets/lotteries.js     8 个彩种的规则定义、官方接口字段 → 统一结构
assets/analysis.js      频率 / 遗漏 / 奇偶 / 大小 / 和值 / 跨度 / 三区 / AC值 / 连号 / 重号
assets/recommend.js     6 种统计策略生成候选组合
assets/backtest.js      按官方奖级评奖、走查式回测、超几何分布理论值
assets/charts.js        Canvas 柱状图与折线图
assets/app.js           视图与交互
data/draws.js           开奖数据（脚本生成，不要手改）
scripts/fetch-data.sh   抓取官方接口并生成 data/draws.js
scripts/make-icons.ps1  生成 PWA 图标
```

## 数据来源

| 接口 | 覆盖彩种 | 必需请求头 |
|---|---|---|
| `www.cwl.gov.cn/.../findDrawNotice` | 双色球、七乐彩、福彩3D、快乐8 | `Referer: https://www.cwl.gov.cn/`，且必须走 HTTPS |
| `webapi.sporttery.cn/gateway/lottery/getHistoryPageListV1.qry` | 超级大乐透(gameNo=85)、排列3(35)、排列5(350133) | `Referer: https://static.sporttery.cn/` |

两个接口都免费、无需 key、有真实 CORS 需求差异：**它们不返回 CORS 头，浏览器无法直接调用**，所以采用「脚本抓取 → 静态文件 → 前端读本地文件」的结构，而不是前端直连。

刷新数据：

```bash
bash scripts/fetch-data.sh 120
```

脚本在每个请求之间强制 `sleep 3`。批量扫描 gameNo 曾触发过对方 WAF 的 567 拦截，请不要去掉这个间隔。

## 自动更新

`.github/workflows/update-data.yml` 每天北京时间 23:45 抓取一次并提交 `data/draws.js`。GitHub runner 在海外，官方接口可能对非大陆 IP 限流，因此脚本失败会退避重试 3 次。

开启 GitHub Pages（Settings → Pages → Deploy from branch）后，站点即为 PWA。

## 已知缺口：七星彩

七星彩没有可用的免费官方数据源。已验证不可行的路径：

- `webapi.sporttery.cn` 的 `getHistoryPageListV1` 对其返回 `total:0` 空列表
- 500.com 历史页 404
- 新浪 `match.lottery.sina.com.cn` / `lotto.sina.cn` 接口 404 或重定向到首页
- `static.sporttery.cn/uniform/lottery/qxc_list.js` 无内容
- `isports.lottery.gov.cn` 不可达

其余可用源均需付费 key。因此该彩种在 `lotteries.js` 的 `UNAVAILABLE` 中如实登记，并在「说明」页展示原因——**没有用假数据填充**。

## 关于「推荐」

`recommend.js` 提供 6 种策略（高频主导、遗漏回补、冷热均衡、冷热对冲、低频逆向、纯随机）。它们只改变**选号的方式**，不改变任何一注的中奖概率。双色球一注中头奖的概率恒为 1 / 17,721,088。

「回测验证」页的存在就是为了证伪这一点：它用走查法（每期只用该期之前的历史生成推荐，再与该期真实开奖比对），把实测命中分布和超几何分布的理论值并排展示。两者基本重合。

## 已验证的事实

- 7 个彩种全部载入并渲染：双色球 120 期、大乐透 100 期、七乐彩 120 期、快乐8 120 期、福彩3D 120 期、排列3 100 期、排列5 100 期
- 双色球总组合数 17,721,088、任一奖概率 6.7095%；大乐透 21,425,712、6.6705%
- 大乐透按现行**七奖级**规则评奖（旧九奖级表已废弃，见 `lotteries.js` 注释）
- 福彩3D 的官方接口不返回各奖级金额，回测按官方固定单注奖金折算（直选 1040 / 组选三 346 / 组选六 173）
- 组选三与组选六按开奖号码的重复结构分别计价
- 候选号码与回测记录只写入本机 `localStorage`，不上传任何数据
