# 知行日课 · Zhixing

个人离线 PWA，管理日程、任务、目标、专注、计数、习惯、日记、身心、借款及会费。业务数据和凭证保存在设备上的 IndexedDB。安装后通过 Service Worker 离线运行。

[打开知行日课 v0.1.1](https://gpetrichor.github.io/zhixing/)

## 本机运行

请准备 Node.js 24 或更新版本。在项目目录运行：

```sh
npm ci --ignore-scripts
npm run dev
```

开发模式用于功能调试。用生产预览验证缓存：

```sh
npm run build
npm run preview
```

生产目录为 dist，完整目录可放到任何 HTTPS 静态托管。请保持应用地址和路径稳定。更换域名时，通过应用导出备份再导入。

## iPhone 安装

1. 在 Safari 打开发布后的 HTTPS 地址。
2. 用分享菜单选择「添加到主屏幕」。如果系统显示「作为网页 App 打开」，保持开启，然后添加。
3. 从主屏幕打开知行日课，保持联网直至顶部显示「离线已就绪」。
4. 开启飞行模式，关闭再从主屏幕重开。用少量虚构资料完成 [真机验收](IPHONE_CHECKLIST.md)，再录入个人资料。

普通局域网 HTTP 地址适用于预览界面。iPhone 正式安装和 Service Worker 使用 HTTPS。[Apple 安装说明](https://support.apple.com/guide/iphone/turn-a-website-into-an-app-iphea86e5236/ios)

## 免费静态部署

GitHub Pages 配置在 .github/workflows/pages.yml，支持项目子路径及哈希路由。确认愿意用公开代码仓库后，在 GitHub Pages 设置中选 GitHub Actions，然后手动运行「Publish Zhixing to Pages」。发布产物仅包含 dist；请勿提交个人备份、凭证或真实业务数据。GitHub Free 的 Pages 适用于公开仓库。已有 HTTPS 静态空间时，可以直接上传 dist，无需创建 GitHub 仓库。[GitHub Pages 配置说明](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## 数据保护

在「我的 → 数据备份与恢复」导出完整 JSON，文件包含图片等敏感信息。新地址或新设备上通过备份导入。覆盖模式会请求确认并先发起当前备份下载。备份文件没有应用层加密。浏览器可能回收数据，请定期另存。[WebKit 存储策略](https://webkit.org/blog/14403/updates-to-storage-policy/)

借款金额按整数分保存。会费状态与实收金额独立。学习时长直接来自专注历史，考试分数由手动评估录入。跨午夜的专注归入启动时的本地日。iOS 无法保证离线锁屏响铃。

## 验证

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

有现成 Chromium 可通过 ZHIXING_CHROMIUM 指定可执行文件路径。端到端测试仅启动本机环回服务器。结果与边界见 [测试报告](TEST_REPORT.md)。
