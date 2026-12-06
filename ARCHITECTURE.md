# 架构
Vite 生产构建、React 页面、CSS Aurora 设计令牌、Lucide 线性图标。哈希路由可在子路径静态部署。Dexie 操作 IndexedDB。纯领域函数处理自然日期、重复规则、金额和统计。记录身份由业务键或 UUID 决定。
离线 worker 由构建脚本生成，使用完整内容哈希预缓存同源发布资源。安装为独立应用。页面和数据无远程 API、动画外链或遥测。
开发层使用 Node 单元测试、独立 fake-indexeddb 与 Playwright。
