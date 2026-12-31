<script>
export default {
  onLaunch() {
    // 晚信 uni-app 端启动；会话由各页面按需与 /api 交互。
  },
  onThemeChange() {},
}
</script>

<style>
/* =====================================================================
 * 晚信 · 夜航视觉体系（uni-app 跨端版）
 * 转译自根工程 src/ui/style.css：px→rpx(×2)，主题变量由各页面根节点
 * 经 :style 注入（见 common/theme.js）。仅使用 uni-app 支持的 CSS 特性。
 * ===================================================================== */

/* ---------- 页面基底 ---------- */
page {
  background: #060a14;
  color: #ebeef7;
  font-size: 30rpx;
  line-height: 1.65;
  font-family: -apple-system, "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif;
}
.wx-shell {
  min-height: 100vh;
  width: 100%;
  padding-bottom: calc(140rpx + env(safe-area-inset-bottom));
  box-sizing: border-box;
  background: linear-gradient(168deg, var(--wx-bg1), var(--wx-bg2) 58%, var(--wx-bg3));
  color: var(--wx-text);
}
.wx-shell.wx-chat-page { padding-bottom: 0; min-height: 100vh; display: flex; flex-direction: column; }

/* 通用文本 */
.wx-muted { color: var(--wx-muted); font-size: 26rpx; }
.wx-small { font-size: 22rpx; color: var(--wx-muted); }
.wx-error { color: var(--wx-warn); font-size: 26rpx; margin: 16rpx 0; }
.wx-notice { color: var(--wx-muted); font-size: 26rpx; margin: 16rpx 0; }

/* 通用按钮（对应根工程 button 主样式） */
.wx-btn {
  display: inline-flex; align-items: center; justify-content: center;
  min-height: 84rpx; padding: 18rpx 36rpx;
  border: none; border-radius: 28rpx;
  background: linear-gradient(140deg, var(--wx-sendG1), var(--wx-sendG2));
  color: #141001; font-size: 28rpx; letter-spacing: 6rpx;
  line-height: 1.3;
}
.wx-btn[disabled] { opacity: .45; }
.wx-btn.wx-secondary {
  background: rgba(255,255,255,0.04);
  color: var(--wx-muted); border: 1rpx solid var(--wx-line);
}
.wx-btn.wx-ghost {
  background: transparent; color: var(--wx-gold);
  border: 1rpx solid var(--wx-hairline);
}

/* 眉标 + 区块头 */
.wx-eyebrow {
  font-size: 22rpx; color: var(--wx-goldDim); letter-spacing: 20rpx;
  font-style: italic; margin: 0;
}
.wx-album-actions {
  position: relative; display: flex; align-items: center; gap: 20rpx;
  padding: 44rpx 32rpx 40rpx;
}
.wx-album-actions::after {
  content: ''; position: absolute; left: 4%; right: 4%; bottom: 0; height: 1rpx;
  background: linear-gradient(90deg, transparent, var(--wx-hairline), transparent);
}
.wx-album-title {
  flex: 1; text-align: center; font-size: 40rpx; letter-spacing: 24rpx;
  font-weight: 400; color: var(--wx-text);
  font-family: "Songti SC", "Noto Serif SC", serif;
}

/* 河灯（空态/列表装饰） */
.wx-lantern {
  display: inline-block; width: 30rpx; height: 34rpx;
  border-radius: 45% 45% 30% 30%;
  background: radial-gradient(circle at 50% 34%, #ffe2ae, #edab60 70%);
  box-shadow: 0 0 18rpx rgba(233,168,90,.55);
}
.wx-lantern.dim { opacity: .22; box-shadow: none; }
.wx-empty {
  display: flex; flex-direction: column; align-items: center; gap: 26rpx;
  text-align: center; color: var(--wx-muted); font-size: 26rpx; line-height: 1.9;
  border: 1rpx dashed var(--wx-line); border-radius: 24rpx;
}

/* 通用卡（我的/仪式等面板） */
.wx-card {
  padding: 40rpx 40rpx; border-radius: 36rpx;
  background: var(--wx-panel); border: 1rpx solid var(--wx-line);
  margin-bottom: 28rpx;
}
.wx-card-title {
  margin: 0 0 26rpx; font-size: 30rpx; letter-spacing: 32rpx;
  color: var(--wx-gold); font-weight: 400;
  font-family: "Songti SC", "Noto Serif SC", serif;
}
.wx-hint { color: var(--wx-faint); font-size: 24rpx; line-height: 1.7; margin-top: 18rpx; }

/* ---------- 玄关 ---------- */
.wx-sky { position: relative; padding: 120rpx 48rpx 40rpx; text-align: center; overflow: hidden; }
.wx-arc {
  position: absolute; left: -12%; right: -12%; top: -340rpx; height: 560rpx;
  border-radius: 0 0 50% 50%;
  background: linear-gradient(180deg, rgba(16,29,51,.6), var(--wx-sky));
  border-bottom: 1rpx solid var(--wx-hairline);
}
.wx-stars { position: absolute; top: 0; left: 0; right: 0; height: 320rpx; }
.wx-brand {
  position: relative; font-size: 62rpx; letter-spacing: 40rpx; color: #e8dcb8;
  text-shadow: 0 0 40rpx rgba(217,188,132,.35);
  font-family: "Songti SC", "Noto Serif SC", serif;
}
.wx-tagline {
  position: relative; display: block; margin-top: 14rpx;
  font-size: 24rpx; color: var(--wx-muted); letter-spacing: 8rpx;
}
.wx-resume {
  margin: 20rpx 64rpx 0; padding: 28rpx 40rpx;
  border: 1rpx solid var(--wx-hairline); border-radius: 32rpx;
  background: rgba(217,188,132,.06);
}
.wx-resume-text { color: var(--wx-gold); font-size: 28rpx; letter-spacing: 3rpx; }

/* 门页角色卡 */
.wx-cards { padding: 28rpx 48rpx 0; }
.wx-character-card {
  position: relative; display: flex; align-items: center; gap: 28rpx;
  padding: 32rpx; margin-bottom: 28rpx;
  background: var(--wx-panel); border: 1rpx solid var(--wx-line); border-radius: 40rpx;
}
.wx-character-card.wx-active {
  border-color: var(--wx-gold);
  background: rgba(217,188,132,.08);
  box-shadow: 0 0 32rpx rgba(217,188,132,.16);
}
.wx-pick-avatar { flex: none; width: 116rpx; height: 116rpx; border-radius: 58rpx; overflow: hidden; background: var(--wx-field); }
.wx-pick-avatar image { width: 100%; height: 100%; }
.wx-pick-text { flex: 1; min-width: 0; }
.wx-pick-name { display: block; font-size: 34rpx; color: var(--wx-text); font-family: "Songti SC", "Noto Serif SC", serif; }
.wx-pick-scene { display: block; font-size: 22rpx; color: var(--wx-muted); margin-top: 4rpx; letter-spacing: 4rpx; }
.wx-pick-intro { display: block; font-size: 24rpx; color: var(--wx-text); margin-top: 10rpx; opacity: .85; }
.wx-pick-opening { display: block; font-size: 22rpx; color: var(--wx-faint); margin-top: 8rpx; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wx-pick-dot { flex: none; width: 34rpx; height: 34rpx; border-radius: 50%; border: 3rpx solid var(--wx-line); }
.wx-character-card.wx-active .wx-pick-dot { border-color: var(--wx-gold); background: radial-gradient(circle, var(--wx-gold) 0 8rpx, transparent 9rpx); }
.wx-gate-lead { padding: 0 48rpx; color: var(--wx-muted); font-size: 27rpx; }
.wx-gate-lead { text-align: center; }

/* 邀请码 */
.wx-invite { padding: 6rpx 48rpx; }
.wx-invite-label { display: flex; align-items: center; gap: 16rpx; color: var(--wx-goldDim); font-size: 25rpx; margin-bottom: 14rpx; }
.wx-invite-input {
  display: flex; align-items: center; gap: 18rpx; height: 96rpx;
  padding: 0 32rpx; border-radius: 999rpx;
  border: 1rpx solid var(--wx-line); background: var(--wx-field);
}
.wx-invite-input input { flex: 1; color: var(--wx-gold); font-size: 28rpx; letter-spacing: 4rpx; }
.wx-footnote { padding: 8rpx 48rpx; color: var(--wx-faint); font-size: 22rpx; text-align: center; }

/* 玄关主卡 + 宫格 */
.wx-foyer { padding: 0 40rpx; }
.wx-foyer-article {
  display: flex; align-items: stretch; gap: 26rpx;
  padding: 34rpx; border-radius: 44rpx;
  border: 1rpx solid var(--wx-hairline); background: var(--wx-panel);
}
.wx-radio-text { flex: 1; min-width: 0; }
.wx-greet { font-family: "Songti SC", "Noto Serif SC", serif; letter-spacing: 6rpx; color: var(--wx-muted); font-size: 26rpx; }
.wx-foyer-name { margin: 8rpx 0 2rpx; font-size: 56rpx; font-family: "Songti SC", "Noto Serif SC", serif; color: var(--wx-text); }
.wx-foyer-opening { margin: 20rpx 0; padding-left: 24rpx; border-left: 2rpx solid var(--wx-gold); font-family: "Songti SC", "Noto Serif SC", serif; font-size: 27rpx; }
.wx-foyer-grid { display: flex; flex-wrap: wrap; gap: 20rpx; margin-top: 28rpx; }
.wx-foyer-tile {
  width: calc(50% - 10rpx); box-sizing: border-box;
  padding: 28rpx 30rpx 26rpx; border-radius: 36rpx;
  background: var(--wx-panel); border: 1rpx solid var(--wx-line);
  position: relative; text-align: left;
}
.wx-foyer-tile-btn { background: none; border: none; padding: 0; margin: 0; line-height: inherit; }
.wx-foyer-tile-btn::after { border: none; }
.wx-tile-title { display: block; font-size: 29rpx; letter-spacing: 10rpx; color: var(--wx-text); font-family: "Songti SC", "Noto Serif SC", serif; margin-top: 12rpx; }
.wx-tile-sub { display: block; font-size: 22rpx; color: var(--wx-muted); margin-top: 4rpx; line-height: 1.5; }
.wx-tile-badge {
  position: absolute; top: 18rpx; right: 18rpx; min-width: 34rpx;
  padding: 2rpx 12rpx; border-radius: 999rpx; text-align: center;
  background: linear-gradient(140deg, #f0d89a, #c9a34e); color: #141001; font-size: 20rpx; font-weight: 700;
}
.wx-care-note {
  margin: 6rpx 0 20rpx; padding: 16rpx 26rpx; border-radius: 24rpx;
  border: 1rpx dashed var(--wx-hairline); background: rgba(217,188,132,.06);
  font-size: 26rpx; color: var(--wx-text); line-height: 1.7;
}

/* 羁绊条 */
.wx-bond { margin: 10rpx 0 18rpx; }
.wx-bond-head { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 12rpx; }
.wx-bond-title { color: var(--wx-gold); font-size: 27rpx; letter-spacing: 8rpx; font-family: "Songti SC", "Noto Serif SC", serif; }
.wx-bond-meta { color: var(--wx-muted); font-size: 22rpx; }
.wx-bond-track { position: relative; height: 12rpx; border-radius: 999rpx; background: rgba(217,188,132,.12); overflow: hidden; border: 1rpx solid var(--wx-hairline); }
.wx-bond-bar { display: block; height: 100%; border-radius: 999rpx; background: linear-gradient(90deg, var(--wx-goldDim), var(--wx-gold)); box-shadow: 0 0 16rpx rgba(217,188,132,.5); transition: width .5s cubic-bezier(.2,.8,.2,1); }

/* ---------- 聊天 ---------- */
.wx-chat-header {
  position: relative; display: flex; align-items: center; gap: 16rpx;
  padding: calc(20rpx + env(safe-area-inset-top)) 28rpx 20rpx;
  background: var(--wx-glass);
}
.wx-back { background: none; border: none; padding: 0 8rpx; margin: 0; line-height: 1; }
.wx-back::after { border: none; }
.wx-back-text { color: var(--wx-muted); font-size: 27rpx; }
.wx-chat-who { display: flex; align-items: center; gap: 20rpx; flex: 1; min-width: 0; }
.wx-chat-name { font-size: 34rpx; color: var(--wx-text); font-family: "Songti SC", "Noto Serif SC", serif; }
.wx-chat-sub { font-size: 20rpx; color: var(--wx-faint); letter-spacing: 8rpx; margin-top: 4rpx; }
.wx-icon-btn {
  width: 76rpx; height: 76rpx; padding: 0; margin: 0;
  background: rgba(255,255,255,.03); border: 1rpx solid var(--wx-line); border-radius: 32rpx;
  display: flex; align-items: center; justify-content: center;
}
.wx-icon-btn::after { border: none; }
.wx-icon-btn text { color: var(--wx-muted); font-size: 24rpx; line-height: 1; }

.wx-history-intro {
  text-align: center; color: var(--wx-faint); font-size: 22rpx; letter-spacing: 16rpx;
  padding: 28rpx 0 44rpx;
}
.wx-history-intro::before, .wx-history-intro::after { content: ' · '; color: var(--wx-hairline); }
.wx-bubble-row { display: flex; gap: 16rpx; align-items: flex-start; margin-bottom: 34rpx; }
.wx-bubble-row.wx-user { justify-content: flex-end; }
.wx-bubble-avatar { flex: none; width: 72rpx; height: 72rpx; border-radius: 36rpx; overflow: hidden; background: var(--wx-field); }
.wx-bubble-avatar image { width: 100%; height: 100%; }
.wx-bubble {
  max-width: 76%; padding: 24rpx 32rpx; box-sizing: border-box;
  border-radius: 40rpx 40rpx 40rpx 14rpx;
  background: rgba(53,74,128,.94); color: #eaf0fc;
  font-size: 29rpx; line-height: 1.78;
  word-break: break-word; white-space: pre-wrap;
}
.wx-bubble-row.wx-user .wx-bubble { border-radius: 40rpx 40rpx 14rpx 40rpx; background: linear-gradient(150deg, var(--wx-meBub1), var(--wx-meBub2)); color: var(--wx-meBubText); }
.wx-bubble.wx-pending { opacity: .75; }
.wx-bubble.wx-highlight { outline: 4rpx solid var(--wx-gold); outline-offset: 8rpx; }
.wx-msg-tools { display: flex; justify-content: flex-end; margin-top: 10rpx; }
.wx-bubble-btn {
  background: none; border: none; padding: 6rpx 20rpx; margin: 0; line-height: 1.4;
  color: rgba(255,255,255,.55); font-size: 26rpx; letter-spacing: 4rpx;
}
.wx-bubble-btn::after { border: none; }
.wx-typing-row { display: flex; gap: 16rpx; align-items: center; opacity: .8; }
.wx-typing { color: var(--wx-muted); font-size: 26rpx; }
.wx-chat-status { text-align: center; color: var(--wx-faint); font-size: 22rpx; letter-spacing: 12rpx; padding: 20rpx 0; }

/* 聊天输入区 */
.wx-composer { padding: 20rpx 28rpx calc(28rpx + env(safe-area-inset-bottom)); background: var(--wx-glass); }
.wx-composer-svc { display: flex; align-items: center; gap: 16rpx; margin: 10rpx 0; }
.wx-ref-bar {
  display: flex; align-items: center; gap: 16rpx;
  padding: 18rpx 26rpx; border-left: 4rpx solid var(--wx-gold); border-radius: 8rpx 28rpx 28rpx 8rpx;
  background: rgba(217,188,132,.08); font-size: 26rpx; margin: 12rpx 0;
}
.wx-ref-bar text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--wx-text); }
.wx-ref-bar button { background: none; border: none; padding: 0; margin: 0; color: var(--wx-gold); font-size: 24rpx; line-height: 1.5; }
.wx-ref-bar button::after { border: none; }
.wx-input-pill {
  display: flex; align-items: flex-end; gap: 16rpx;
  padding: 12rpx; border-radius: 52rpx;
  border: 1rpx solid var(--wx-line); background: rgba(255,255,255,.03);
}
.wx-input-pill textarea {
  flex: 1; min-height: 72rpx; max-height: 320rpx; padding: 20rpx 28rpx;
  font-size: 29rpx; line-height: 1.5; color: var(--wx-text); background: transparent;
}
.wx-send-btn {
  flex: none; width: 88rpx; height: 88rpx; padding: 0; margin: 0;
  border-radius: 999rpx; display: flex; align-items: center; justify-content: center;
  background: linear-gradient(140deg, var(--wx-sendG1), var(--wx-sendG2)); color: #141001;
}
.wx-send-btn::after { border: none; }
.wx-send-btn[disabled] { opacity: .45; }
.wx-send-btn text { font-size: 30rpx; color: #141001; line-height: 1; }
.wx-chip-row { display: flex; flex-wrap: wrap; gap: 14rpx; margin-bottom: 20rpx; }
.wx-chip {
  padding: 14rpx 30rpx; border-radius: 999rpx; font-size: 26rpx;
  border: 1rpx solid var(--wx-hairline); color: var(--wx-gold); background: rgba(255,255,255,.03);
}
.wx-chip.wx-chip-active { color: var(--wx-text); border-color: var(--wx-gold); background: rgba(217,188,132,.12); }

/* ---------- 经历卡（纸品信笺）---------- */
.wx-card-search { display: flex; align-items: center; gap: 16rpx; margin: 30rpx 0 8rpx; }
.wx-card-search input {
  flex: 1; height: 88rpx; padding: 0 36rpx; border-radius: 999rpx;
  border: 1rpx solid var(--wx-line); background: var(--wx-field); color: var(--wx-text); font-size: 28rpx;
}
.wx-card-count { color: var(--wx-faint); font-size: 24rpx; padding: 0 48rpx; }
.wx-card-month { margin: 40rpx 0; }
.wx-card-month-h { text-align: center; color: var(--wx-gold); font-size: 30rpx; letter-spacing: 20rpx; font-family: "Songti SC", "Noto Serif SC", serif; }
.wx-card-river { display: block; gap: 24rpx; padding: 30rpx 26rpx; border-radius: 44rpx; border: 1rpx solid var(--wx-line); margin: 26rpx 32rpx 0; }
.wx-letter-paper {
  position: relative; display: block; padding: 50rpx 46rpx; margin: 30rpx 0;
  background: linear-gradient(165deg, var(--wx-paper), var(--wx-paper2));
  border-radius: 0 60rpx 40rpx 40rpx; text-align: left;
}
.wx-letter-paper::after {
  content: ''; position: absolute; left: 16rpx; right: 16rpx; top: 16rpx; bottom: 16rpx;
  border: 1rpx dashed rgba(58,50,38,.26); border-radius: inherit; pointer-events: none;
}
.wx-paper-title { display: block; font-size: 38rpx; color: var(--wx-ink); font-family: "Songti SC", "Noto Serif SC", serif; margin: 12rpx 0; }
.wx-paper-date { display: inline-block; font-size: 22rpx; color: var(--wx-inkSoft); letter-spacing: 4rpx; }
.wx-paper-body { display: block; font-size: 29rpx; line-height: 1.95; color: #4a4132; margin-top: 18rpx; word-break: break-all; }
.wx-paper-body.wx-clamp-3 { overflow: hidden; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; }
.wx-form-label { display: block; font-size: 26rpx; color: var(--wx-inkSoft); margin: 26rpx 0 12rpx; }
.wx-form-input {
  width: 100%; height: 92rpx; box-sizing: border-box; padding: 0 28rpx;
  border: 1rpx solid rgba(58,50,38,.24); border-radius: 24rpx;
  background: rgba(255,255,255,.5); color: var(--wx-ink); font-size: 30rpx;
}
.wx-form-textarea {
  width: 100%; min-height: 280rpx; box-sizing: border-box; padding: 24rpx 28rpx;
  border: 1rpx solid var(--wx-line); border-radius: 24rpx;
  background: var(--wx-field); color: var(--wx-text); font-size: 28rpx;
}

/* ---------- 朋友圈 ---------- */
.wx-moment { position: relative; padding: 32rpx 36rpx; border-radius: 36rpx; background: var(--wx-panel); border: 1rpx solid var(--wx-line); margin-bottom: 24rpx; }
.wx-moment.wx-character { border-left: 4rpx solid var(--wx-gold); }
.wx-moment-head { display: flex; align-items: center; flex-wrap: wrap; gap: 12rpx; }
.wx-moment-author { font-size: 29rpx; color: var(--wx-text); font-family: "Songti SC", "Noto Serif SC", serif; }
.wx-moment-character .wx-moment-author { color: var(--wx-gold); }
.wx-moment-tag { font-size: 22rpx; color: var(--wx-muted); }
.wx-moment-time { margin-left: auto; color: var(--wx-faint); font-size: 21rpx; }
.wx-moment-body { margin: 18rpx 0 24rpx; font-size: 29rpx; line-height: 1.85; color: var(--wx-text); word-break: break-all; white-space: pre-wrap; }
.wx-moment-tools { display: flex; gap: 16rpx; }
.wx-pill-btn {
  padding: 10rpx 32rpx; border-radius: 999rpx; font-size: 26rpx; line-height: 1.6;
  border: 1rpx solid var(--wx-hairline); color: var(--wx-muted); background: transparent;
}
.wx-pill-btn::after { border: none; }
.wx-pill-btn.wx-liked { color: #e88a9a; border-color: rgba(232,138,154,.5); }
.wx-moment-comments { margin-top: 24rpx; padding: 20rpx 28rpx; border-radius: 24rpx; background: rgba(0,0,0,.14); border: 1rpx solid var(--wx-line); }
.wx-comment-line { font-size: 26rpx; color: var(--wx-muted); line-height: 1.7; margin-bottom: 8rpx; }
.wx-comment-line .wx-strong { color: var(--wx-gold); }
.wx-tags { display: flex; flex-wrap: wrap; gap: 12rpx; margin: 16rpx 0 20rpx; }
.wx-tag-chip {
  padding: 6rpx 28rpx; border-radius: 999rpx; font-size: 24rpx;
  border: 1rpx solid var(--wx-line); color: var(--wx-muted); background: transparent; line-height: 1.7;
}
.wx-tag-chip.wx-chip-active { color: var(--wx-gold); border-color: var(--wx-hairline); }
.wx-tag-chip::after { border: none; }

/* ---------- 我的 ---------- */
.wx-me-met {
  display: flex; align-items: baseline; justify-content: space-between; gap: 20rpx;
  padding: 30rpx 40rpx; border-radius: 36rpx; background: var(--wx-panel); border: 1rpx solid var(--wx-line);
  margin-bottom: 30rpx;
}
.wx-me-met-em { color: var(--wx-gold); font-size: 44rpx; font-style: normal; margin: 0 6rpx; }
.wx-me-met small { color: var(--wx-goldDim); font-size: 22rpx; }
.wx-me-avatar-card {
  display: flex; align-items: center; gap: 30rpx; padding: 32rpx 40rpx;
  border-radius: 36rpx; background: var(--wx-panel); border: 1rpx solid var(--wx-line);
  margin-bottom: 30rpx; width: 100%; box-sizing: border-box; text-align: left;
}
.wx-me-avatar-card::after { border: none; }
.wx-mood-grid { display: flex; flex-wrap: wrap; gap: 14rpx; margin: 8rpx 0 24rpx; }
.wx-mood-item {
  width: calc(25% - 11rpx); box-sizing: border-box; padding: 18rpx 0;
  border: 1rpx solid var(--wx-line); border-radius: 28rpx;
  display: flex; flex-direction: column; align-items: center; gap: 6rpx;
  background: transparent; color: var(--wx-muted);
}
.wx-mood-item::after { border: none; }
.wx-mood-item.wx-chip-active { border-color: var(--wx-gold); color: var(--wx-gold); background: rgba(217,188,132,.1); }
.wx-mood-face { font-size: 34rpx; line-height: 1.2; }
.wx-mood-label { font-size: 22rpx; letter-spacing: 4rpx; }
.wx-memory-list { margin-top: 20rpx; }
.wx-memory-cell { display: flex; align-items: baseline; gap: 16rpx; padding: 12rpx 0; border-bottom: 1rpx solid var(--wx-line); }
.wx-memory-cell:last-child { border-bottom: none; }
.wx-memory-fact { flex: 1; min-width: 0; font-size: 26rpx; color: var(--wx-muted); line-height: 1.65; }
.wx-memory-del { background: none; border: none; padding: 0 12rpx; margin: 0; color: var(--wx-faint); font-size: 22rpx; line-height: 1.4; }
.wx-memory-del::after { border: none; }
.wx-lantern-run { display: flex; gap: 20rpx; margin-top: 24rpx; }

/* ---------- 生活服务 ---------- */
.wx-service-group { margin-bottom: 36rpx; }
.wx-service-group-h { font-size: 30rpx; letter-spacing: 16rpx; color: var(--wx-gold); font-family: "Songti SC", "Noto Serif SC", serif; margin-bottom: 20rpx; }
.wx-service-grid { display: flex; flex-wrap: wrap; gap: 18rpx; }
.wx-service-item {
  width: calc(33.33% - 12rpx); box-sizing: border-box; padding: 28rpx 24rpx;
  border-radius: 32rpx; border: 1rpx solid var(--wx-line); background: var(--wx-panel);
  text-align: left; line-height: 1.5;
}
.wx-service-item::after { border: none; }

/* ---------- 小小仪式 ---------- */
.wx-hero-badge { position: absolute; top: 26rpx; right: 26rpx; }
.wx-letter-item {
  display: block; width: 100%; box-sizing: border-box; text-align: left;
  padding: 24rpx 32rpx; border-radius: 28rpx; margin-bottom: 16rpx;
  background: rgba(0,0,0,.14); border: 1rpx solid var(--wx-line); color: var(--wx-text);
}
.wx-letter-item::after { border: none; }
.wx-letter-item.wx-unread { border-color: var(--wx-hairline); }
.wx-letter-letter-body { margin: 0; font-size: 28rpx; line-height: 1.9; word-break: break-all; }
.wx-wish-item { display: flex; gap: 20rpx; align-items: flex-start; font-size: 27rpx; color: var(--wx-text); line-height: 1.7; margin-bottom: 18rpx; }
.wx-anni-item { display: flex; align-items: center; gap: 20rpx; padding: 20rpx 28rpx; border-radius: 28rpx; background: rgba(0,0,0,.14); border: 1rpx solid var(--wx-line); margin-bottom: 16rpx; }
.wx-anni-item-text { flex: 1; min-width: 0; }
.wx-gift-reply {
  margin-top: 24rpx; padding: 22rpx 32rpx; border-radius: 28rpx;
  border: 1rpx solid var(--wx-hairline); background: rgba(217,188,132,.08);
  font-size: 28rpx; line-height: 1.85; color: var(--wx-text);
}

/* ---------- 造型小屋 ---------- */
.wx-house-stage {
  position: relative; width: 100%; box-sizing: border-box; height: 880rpx;
  margin: 0 auto; border-radius: 52rpx; overflow: hidden; display: flex; justify-content: center;
  border: 1rpx solid var(--wx-hairline);
  background: radial-gradient(120% 90% at 50% 0%, rgba(217,188,132,.07), transparent 70%), var(--wx-bg1);
}
.stage-figure { position: absolute; top: 0; left: 0; right: 0; bottom: 0; }
.wx-stage-img { width: 100%; height: 100%; }
/* Layer2D 帧动效类（common/avatar.js 动态创建，类名与根工程 av25-* 对应） */
.wx-av25-figure { position: absolute; top: 0; left: 0; right: 0; bottom: 0; }
.wx-av25-frame { position: absolute; top: 0; left: 0; width: 100%; height: 100%; object-fit: contain; }
.wx-av25-blink-frame { opacity: 0; }
.wx-av25-blinking .wx-av25-frame { opacity: 0; }
.wx-av25-blinking .wx-av25-blink-frame { opacity: 1; }
.wx-av25-breathe { animation: wxBreathe 4.2s ease-in-out infinite; }
@keyframes wxBreathe { 0%,100% { transform: scale(1) translateY(0); } 50% { transform: scale(1.012) translateY(-6rpx); } }
.wx-fallback { position: absolute; top: 0; left: 0; right: 0; bottom: 0; display: flex; align-items: center; justify-content: center; }
.wx-hint-pill {
  position: absolute; left: 20rpx; right: 20rpx; bottom: 20rpx;
  font-size: 22rpx; color: var(--wx-muted); text-align: center;
  background: rgba(0,0,0,.35); border: 1rpx solid var(--wx-hairline);
  border-radius: 999rpx; padding: 12rpx 30rpx;
}
.wx-pack {
  position: relative; display: block; width: 100%; box-sizing: border-box; text-align: left;
  padding: 26rpx 32rpx; margin-bottom: 18rpx;
  border: 1rpx solid var(--wx-line); border-radius: 32rpx; background: transparent;
  color: var(--wx-text); line-height: 1.6;
}
.wx-pack::after { border: none; }
.wx-pack.wx-chip-active { border-color: var(--wx-gold); background: rgba(217,188,132,.1); }
.wx-pack.wx-locked { opacity: .55; }
.wx-lock { position: absolute; top: 20rpx; right: 24rpx; font-size: 20rpx; color: var(--wx-gold); border: 1rpx solid var(--wx-hairline); border-radius: 999rpx; padding: 4rpx 16rpx; }
.wx-share-mask { position: fixed; top: 0; left: 0; right: 0; bottom: 0; z-index: 90; display: flex; align-items: center; justify-content: center; padding: 48rpx; background: rgba(3,6,12,.72); }

/* ---------- 一起做点什么 ---------- */
.wx-inter-menu { display: flex; flex-wrap: wrap; gap: 16rpx; margin: 10rpx 0 30rpx; }

/* ---------- 底部标签（玻璃胶囊）---------- */
.wx-tabbar-shell {
  position: fixed; left: 0; right: 0; bottom: 0; z-index: 98;
  display: flex; justify-content: center; padding: 0 24rpx calc(20rpx + env(safe-area-inset-bottom));
  pointer-events: none;
}
.wx-tabbar {
  display: flex; gap: 8rpx; padding: 12rpx 20rpx; border-radius: 999rpx;
  border: 1rpx solid var(--wx-line); background: var(--wx-glass);
}
.wx-tab-item {
  padding: 16rpx 44rpx; border-radius: 999rpx; font-size: 28rpx;
  background: transparent; color: var(--wx-muted); border: none; line-height: 1.4;
  font-family: "Songti SC", "Noto Serif SC", serif; letter-spacing: 8rpx; pointer-events: auto;
}
.wx-tab-item::after { border: none; }
.wx-tab-item.wx-tabbar-active { color: var(--wx-gold); background: rgba(217,188,132,.16); }

/* 主题小铺面板 */
.wx-theme-panel {
  position: absolute; top: 96rpx; right: 20rpx; z-index: 40; width: 480rpx;
  padding: 30rpx 26rpx 24rpx; border-radius: 36rpx;
  border: 1rpx solid var(--wx-line); background: var(--wx-panel);
}
.wx-theme-option {
  display: flex; align-items: center; gap: 20rpx; padding: 16rpx 20rpx; border-radius: 26rpx;
  border: 1rpx solid transparent; background: transparent; width: 100%; box-sizing: border-box;
  text-align: left; margin-bottom: 4rpx;
}
.wx-theme-option::after { border: none; }
.wx-theme-option.wx-chip-active { background: #d9bc8417; border: 1rpx solid #d9bc8455; }
.wx-swatch { width: 72rpx; height: 72rpx; border-radius: 20rpx; flex: none; border: 1rpx solid var(--wx-line); }

/* 单行状态条 */
.wx-note { color: var(--wx-muted); font-size: 26rpx; line-height: 1.7; margin: 20rpx 0; }
</style>
