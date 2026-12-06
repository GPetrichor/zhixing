# 开发交接

初始发布标签为 v0.1.0。使用 git tag --list 查看发布标签。产品与视觉基线提交为 6171dcc，数据和业务规则基线为 f9c23e0。工作区状态用 git status --short --branch 核对。

## 已有成果

五个主入口及相关二级页面、离线业务、设计系统、数据库迁移、备份、账务和会费均已纳入源码。生产产物位于 dist/，版本压缩包位于 release/。截图为本机执行 Playwright 产生，保存在 screenshots/。

## 命令与结果

- npm ci --ignore-scripts 安装精确锁定依赖。
- npm run dev 为开发模式，npm run build 与 npm run preview 验证生产离线。
- npm run typecheck、npm run lint、npm test（19 项通过）。
- npm run test:e2e（8 项通过），使用 Chromium。已有可执行文件可以设置 ZHIXING_CHROMIUM，测试端口可设置 ZHIXING_TEST_PORT。
- v0.1.1 的公开 GitHub Pages 部署已验证。[生产安装地址](https://gpetrichor.github.io/zhixing/) · [成功的部署工作流](https://github.com/GPetrichor/zhixing/actions/runs/47633177007)

## 接下来

保留同一 HTTPS 地址，部署后先按 IPHONE_CHECKLIST.md 测试并备份虚构数据。真机未验证的事项见 TEST_REPORT.md。以后修改数据库新增 Dexie 版本，保留历史迁移，调整备份校验时保留旧版本兼容。
