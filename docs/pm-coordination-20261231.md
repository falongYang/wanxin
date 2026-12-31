# 晚信项目总控协调规约（PM 席位）

> 生效时间：2026-12-31 ｜ 制定人：总控 PM Agent ｜ 适用范围：当前工作空间内三个并行会话
> 任何后续会话开工前，必须先读本文件并遵守边界。

## 1. 并行任务登记

| 编号 | 会话 ID | 任务 | 状态(2026-12-31) | 产出形态 |
|---|---|---|---|---|
| T1 | ses_de8ff840fffealEj9EJZ5zz230 | 读取工作空间并制定开发计划 | ✅ 已收敛 | P0 功能打磨 f10dad8 + 本地生产化方案 d3fd8fa（第十二次发版记录） |
| T2 | ses_d351f99f1ffeTDHu4MfcuR76yP | uni-app 前端重构适配 | ✅ 已完成 | 独立 uniapp/ 工程，10 页面，H5 构建通过（c402048 + a5d52d8） |
| T3 | ses_de587ab6bffeIR71HTGO0g2O8f | 万信人物形象与功能设计 | ✅ 已完成 | NPR 形象渲染 commit 501bb51 + P0 功能集 f10dad8 |

## T2 终态验收记录（PM 总控，2026-12-31 22:40）

- **协作模式**：PM 落工程骨架（依赖配置/API 适配层/角色快照/四页面 15 文件）→ PM 避让 → T2 会话接力扩展至 10 页面（玄关/聊天/卡库/卡详情/朋友圈/我的/造型屋/仪式/生活服务/未来信件），自绘 tab-bar 与 gate 组件，把 1.7MB 采样头像优化为 144px。
- **验收**：`uni build` 通过（dist/build/h5/ 576K）；dev 全链路健康（5173 页面 200、静态资源 200、/api 代理直通根工程后端返回三角色清单）；根工程代码零改动（边界遵守 100%）；根工程全量测试 91/91 复跑通过。
- **提交闭环**：`c402048`（PM 骨架 + T2 页面，30 文件）→ `a5d52d8`（T2 全模块对齐打磨）。
- **遗留**：uniapp 端微信小程序平台包未安装（manifest 已配 touristappid，接入时补 `@dcloudio/uni-mp-weixin` 依赖）；真实模型仍为 stub 模式，`MODEL_API_*` 就绪后可切。

## 全局终态（2026-12-31 深夜收官）

- 三任务零冲突收敛，四笔功能提交：`f10dad8`（P0 体验打磨）→ `501bb51`（NPR 形象）→ `d3fd8fa`（本地生产化）→ `c402048` + `a5d52d8`（uni-app 端）。
- 测试与验证：根工程 91/91 全绿；uniapp H5 构建通过；唯一还原点 `f10dad8`（本地生产化方案以 git 为准）。
- 阻塞与决策点：`git push` 待代理环境后重推（github.com:443 当前不可路由）；公网访问需新服务器或内网穿透（用户决策）；原生产数据与邀请名单随到期实例丢失。

## 终态验收记录（PM 总控，2026-12-31 16:00）

- 全量测试：`npm test` **91/91 通过**（含 T3 新增 safety / care-schedule / export 用例）
- 构建：`tsc --noEmit + vite build` 通过（three 独立 chunk 617KB，主包 271KB）
- 定责结论：中途 6 个测试失败文件经基线（git worktree HEAD）对比定责——4 个并发 flake（串行全过）、2 个为 fixture 邀请 `expiresAt: 2026-12-01` 时间炸弹过期所致（已修复）；T3 真缺陷仅 1 处（危机护栏漏报「没有什么意义」类表达），已在途修复并回归通过；`features.mjs` 错字「堆砰→堆砌」由 PM 修复入库。
- 提交闭环：`f10dad8`（P0 体验打磨版，16 文件）+ `501bb51`（T3 NPR 形象渲染，4 文件），工作树已收净。
- T1 越界裁量：其代码改动与 T3 同功能线且最终全绿，裁量为「接力完善」，未回滚。

## 2. 写入边界（冲突防控核心）

**T3（人物形象与功能设计）——现有工程唯一写入者：**
- 白名单：`src/**`、`server/**`、`public/**`、`docs/design/**`、`tests/**`
- 已确认在途改动：`server/safety.mjs`（新增，危机安全护栏 P0-6）、`server/app.mjs`、`server/features.mjs`、`server/index.mjs`、`src/ui/avatar3d.ts`（NPR 插画渲染）、`src/ui/main.tsx`
- 禁区：`package.json`、`vite.config.mts`、`index.html`、`uniapp/**`（T2 领地）、`docs/pm-coordination-20261231.md`（本文件）

**T2（uni-app 重构）——独立目录隔离：**
- 白名单：`uniapp/**`（新建目录，含独立 package.json、vite/uni-app 配置、源码、依赖）
- 禁区（绝对禁止写入）：`src/**`、`server/**`、`public/**`、根 `package.json`、`vite.config.mts`、`index.html`、`docs/**`、`tests/**`
- 说明：uni-app 与现有 Vite+React 工程是两套技术栈，必须从零独立搭建，不得就地迁移或改造现有 src/。现有工程已上线受控试用（101.42.26.83），T3 正在其上迭代，就地迁移 = 直接冲突。

**T1（开发计划）——只读 + 文档产出：**
- 白名单：`docs/plans/**`（新建）或根目录 `*.md` 计划文件
- 禁区：一切代码文件（src/、server/、uniapp/、public/、tests/）与配置文件
- 计划必须以「T2/T3 实际产出」为输入之一，不得虚构未发生的改动。

## 3. 共享资源与接口契约

1. **人物资产**：T3 产出的造型包/SVG/提示词固定放 `public/` 或 `docs/design/`，路径即接口；T2 只读引用，不得复制改写。
2. **角色数据结构**：`server/characters.js`（角色 id、persona、开场）由 T3 维护，T2 在 uni-app 内以只读快照方式引用，字段变更由 T3 通知 PM 统一同步。
3. **角色名单基准**：林舟 / 顾川 / 孙晚（见 README），任何任务不得私自增删角色。
4. **根 package.json**：冻结。T2 的依赖写进 `uniapp/package.json`，不得向根 package.json 追加 scripts/dependencies。
5. **`.temp/`**：各任务自建子目录（T2 用 `.temp/uniapp/`，T3 用 `.temp/avatar-npr/` 等），互不清理对方目录。

## 4. 依赖与合流顺序

- T3 先行完成现有工程迭代（不依赖他人）；
- T2 可与 T3 并行（独立目录无写冲突），但**角色设定、文案、视觉规范以 T3 的设计文档为准**，T3 文档未出前 T2 先搭工程骨架、放占位内容；
- T1 的开发计划最后收口，输入 = 现有工程基线 + T2/T3 产出，作为三线合并后的总路线图。

## 5. 越界处理

PM（总控会话）周期巡检 `git status`：任一任务越界写入他人禁区，PM 有权将该改动回滚或搬移到其白名单目录，并在总控报告中记录。

> AI生成
