# 晚信 uni-app 端（T2 交付，第一阶段骨架）

独立 uni-app（Vue3 + Vite）工程，与根工程（Vite + React PWA）并存，互不改动。
边界规约见根工程 `docs/pm-coordination-20261231.md`：本工程只新增于 `uniapp/`，不碰 `src/`、`server/`、`public/`、根 `package.json`。

## 运行（H5）

```sh
# 前置：根工程 API 服务已启动（根目录执行）
APP_ACCESS_MODE=development MODEL_MODE=stub npm run api   # 127.0.0.1:3001

# 本工程
cd uniapp && npm install
npm run dev:h5     # 开发（/api 自动代理到 3001）
npm run build:h5   # 产物 dist/build/h5/，可子路径部署
```

生产受控模式下 `POST /api/session` 需邀请码（inviteToken），聊天页已做输入处理。

## 页面范围（第一阶段）

- **玄关**：三角色（林舟/顾川/孙晚）选择 + 会话续接
- **聊天**：真实接入现有 `/api/session`、`/api/thread`、`/api/messages`（requestId 幂等），危机安全护栏由服务端 `safety.mjs` 生效
- **朋友圈 / 我的**：骨架占位；「带走我的数据」已接 `/api/export`

## 约定

- 角色数据为 `src/data/characters.js` 只读快照（源：`server/characters.js`，字段变更由 PM 统一同步）
- 头像为 `src/static/avatar/` 采样快照（源：根工程 `public/avatar-packs/*-pack1-open.png`，不修改源文件）
- 小程序/App 平台包未安装；接入时在 `manifest.json` 配 appid 后补对应 `@dcloudio/uni-mp-*` 依赖

> AI生成
