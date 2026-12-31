# 晚信 uni-app 端（T2 交付）

独立 uni-app（Vue 3.4 + Vite 5.2 + @dcloudio 3.0.0-5030920261208003）工程，与根工程（Vite + React PWA）并存，互不改动。
边界规约见根工程 `docs/pm-coordination-20261231.md`：本工程只新增/修改于 `uniapp/`，根工程 `src/`、`server/`、`public/`、`tests/`、`docs/`、根 `package.json` 全部只读。

## 运行（H5）

```sh
# 前置：根工程 API 服务（二选一）
#   验证用（免邀请）：APP_ACCESS_MODE=development MODEL_MODE=stub SQLITE_PATH=$PWD/.temp/uniapp/verify.sqlite API_PORT=3101 node server/index.mjs
#   本地生产化（受控邀请）：见根工程 README（默认 127.0.0.1:3001）
# vite.config.js 的 /api 代理默认指向 3101，联调 3001 时改回即可

cd uniapp && npm install
npm run dev:h5     # http://localhost:5173（/api 代理 → 3101；/avatar-packs 只读映射 ../public/avatar-packs）
npm run build:h5   # 产物 dist/build/h5/（576KB，可子路径/静态托管部署）
```

## 页面矩阵（对齐根工程 PWA 全模块）

| 页面 | 路径 | 说明 |
|---|---|---|
| 玄关 | pages/foyer | 门页（年龄确认+角色选择+受控邀请码）+ 玄关主卡（羁绊条/TA小纸条/五宫格入口/主题小铺） |
| 聊天 | pages/chat | 消息流+requestId 幂等发送+待发碎语队列（编辑/删除/合并）+失败重试+来源经历卡引用+消息回应+搜索置顶+清除会话+H5 语音（Web Speech） |
| 经历卡 | pages/cards | 纸品信笺列表（上海时区年月分组+搜索）/ 详情（预览编辑收藏/续聊/查看来源/删除） |
| 朋友圈 | pages/moments | 发布+心情标签+角色每日动态+点赞评论 |
| 我的 | pages/me | 相遇天数/TA小纸条/TA还记得（记忆暂停/删除）/8心情打卡+河灯streak/羁绊进度/反馈 |
| 造型小屋 | pages/avatar | 2.5D 立绘舞台（眨眼/呼吸/表情换帧）+15套造型包（等级锁判定）+形象码（WX3- 编解码） |
| 生活服务 | pages/services | 11项服务 6 分组+首次授权弹窗+scheme 唤起/网页回退（小程序端复制链接） |
| 小小仪式 | pages/rituals | 每日信箱（收信/未读/拆信）+河灯许愿+小礼物（每日2份）+纪念日（每年重复/倒数） |
| 一起做点什么 | pages/interactions | 三轮二选一/共读故事/同频计时/跨年电台+共养一盏灯+互动留经历卡+未来信件（封存/到期开启/撤回） |

## 关键架构决策

- **造型资产零复制**：不再打包 81MB 立绘。dev 由 `vite.config.js` 只读中间件映射根工程 `../public/avatar-packs`（仅 GET、防目录穿越）；打包头像仅 3×36KB 圆形快照（sharp 裁自 pack1-open 原图）
- **API 契约对齐**：`src/api/client.js` 覆盖根工程 24 个接口；cookie 会话双通道（H5 浏览器自动 + 小程序手动回传 Set-Cookie），`ApiError` 携带 status/code/Retry-After（429 限流提示）
- **角色快照**：`src/data/characters.js` 与 `server/characters.js` 字段一致（林舟/顾川/孙晚），变更由 PM 统一同步
- **形象码 v3**：`WX3-` Base64URL，payload `{v:3,c,p,e}` 与根工程 encodeShareV3/decodeShareV3 互通
- **主题系统**：5 套主题（夜航/晨间/樱雨/奶糖/薄荷）变量与根工程 `style.css` 同源，页面根节点 `:style` 注入 CSS vars，localStorage 持久化
- **未接入（服务端路由未放行，非本端遗漏）**：`GET /api/export`（features.mjs 有 handler 但 app.mjs 路由正则未放行，与现有 PWA 现状一致）

## 小程序适配状态（包已装，未跑真机）

- `npm run dev:mp-weixin` / `build:mp-weixin` 可出包（manifest 已配 mp-weixin）；appid 需替换
- 跨端降级已内置：非 H5 端 造型小屋显示静态帧、生活服务深链降级为复制网页链接、语音输入仅 H5
- 需注意：`uni.request` 域名白名单需在微信后台配置 API 域名；`Layer2D` DOM 动效为 H5 专属（小程序用静态帧降级）

## 验证记录（2026-12-31，dev 模式 3101 stub API + Playwright 390×844 移动视口）

门页选角进入 → 玄关（小纸条/羁绊 26 点）→ 聊天（收发/待发队列/经历卡链路 msg→detail→收藏）→ 经历卡列表分组 → 朋友圈（发布/角色动态/点赞评论）→ 我的（心情打卡 +4 点 26→30、streak+1）→ 造型小屋（表情换帧/等级锁/保存/形象码）→ 服务（授权弹窗）→ 仪式（收信/许愿/送礼/纪念日）→ 互动（三轮二选一→留卡→未来信件封存）。控制台无错误（仅 favicon 404）。走查中发现并修复 3 处：门页 text 换行缺 display:block、聊天 name URL 双重编码、未来信件组件 H5 render 函数崩溃（重构为 SFC）。

> AI生成
