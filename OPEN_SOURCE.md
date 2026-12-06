# 开源依赖与选型

运行时只使用本地打包的 JS、CSS 和图片。所有直接依赖使用精确版本；传递依赖和完整性散列见 package-lock.json。安装禁用包生命周期脚本。下表版本依据实际安装包元数据，许可证正文和上游版权见安装包及构建生成的 THIRD_PARTY_LICENSES.md。依赖均按其许可证分发，未修改上游源代码。

| 包（版本） | 仓库 | 许可证 | 用途 |
|---|---|---|---|
| react / react-dom 19.3.1 | [facebook/react](https://github.com/facebook/react) | MIT | 界面与渲染 |
| dexie 4.4.7 | [dexie/Dexie.js](https://github.com/dexie/Dexie.js) | Apache-2.0 | IndexedDB 封装、可订阅查询、迁移 |
| lucide-react 1.88.0 | [lucide-icons/lucide](https://github.com/lucide-icons/lucide) | ISC（部分原始图标含 MIT 版权声明） | 线性图标 |
| zod 4.6.7 | [colinhacks/zod](https://github.com/colinhacks/zod) | MIT | 按需加载的备份校验 |
| vite 8.4.1 | [vitejs/vite](https://github.com/vitejs/vite) | MIT | 开发与生产构建 |
| typescript 7.0.2 | [microsoft/TypeScript](https://github.com/microsoft/TypeScript) | Apache-2.0 | 领域与数据库类型检查 |
| @types/node 24.10.0 | [DefinitelyTyped](https://github.com/DefinitelyTyped/DefinitelyTyped) | MIT | 测试和构建脚本类型 |
| @playwright/test 1.61.1 | [microsoft/playwright](https://github.com/microsoft/playwright) | Apache-2.0 | 生产浏览器流程和截图 |
| fake-indexeddb 6.2.4 | [dumbmatter/fakeIndexedDB](https://github.com/dumbmatter/fakeIndexedDB) | Apache-2.0 | 独立 IndexedDB 测试 |

Dexie 4 对 Safari IndexedDB 行为提供兼容处理。最终浏览器目标为 Safari 16+，部署资源走同源，真机结果见测试报告。[Dexie Safari 说明](https://dexie.org/docs/IndexedDB-on-Safari)

## 已检索、未加入依赖的候选

| 范围 | 候选 | 实现取舍 |
|---|---|---|
| PWA | [vite-plugin-pwa](https://github.com/vite-pwa/vite-plugin-pwa)、[Workbox](https://github.com/GoogleChrome/workbox) | 资源小且发布时可穷举，使用构建生成的同源预缓存 worker。 |
| 日历、重复与排序 | [FullCalendar](https://github.com/fullcalendar/fullcalendar)、[DayPicker](https://github.com/gpbl/react-day-picker)、[rrule](https://github.com/jakubroztocil/rrule)、[dnd kit](https://github.com/clauderic/dnd-kit) | 自定义任务标记、自然日与月底语义。Pointer Events 支持触控排序。 |
| 待办、目标、计时与计数 | [Super Productivity](https://github.com/super-productivity/super-productivity)、[Taskwarrior](https://github.com/GothenburgBitFactory/taskwarrior)、[Tally Counter](https://github.com/rioastamal/tally-counter) | 参考交互，自行实现本项目的关联、去重及入账规则。 |
| 习惯、热力图和图表 | [Loop Habit Tracker](https://github.com/iSoron/uhabits)、[Cal-Heatmap](https://github.com/wa0x6e/cal-heatmap)、[Chart.js](https://github.com/chartjs/Chart.js) | 原生 CSS 和小型 SVG 可表现所需图表。 |
| 账务、图片与导出 | [hledger](https://github.com/simonmichael/hledger)、[browser-image-compression](https://github.com/Donaldcwl/browser-image-compression)、[Papa Parse](https://github.com/mholt/PapaParse) | 本地 Blob、整数分账本和已验证的导出转义规则，无外部会计模型。 |
| 抽屉与极光背景 | [Radix Primitives](https://github.com/radix-ui/primitives)、[meshgrad](https://github.com/cristicretu/meshgrad) | 原生 dialog 管理焦点及关闭。极光采用 CSS 渐变和原创本地 SVG。 |

Pages 工作流使用 GitHub 官方 checkout、setup-node、configure-pages、upload-pages-artifact 和 deploy-pages。工作流仅手动触发，不带用户数据。[GitHub Pages 工作流文档](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)
