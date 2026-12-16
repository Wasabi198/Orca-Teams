# Orca Teams

独立的 Orca 桌面定制工程。以项目为导航入口，统一管理专属成员、共享成员、群聊和工作区。支持团队模板和跨项目秘书。

## 开发约定

仅跟踪定制代码、脚本、测试和说明。应用副本、宿主程序、用户资料、团队配置、聊天和调试输出保留在本地。以 Git 提交为同步单位，本地 main 上的提交触发 .githooks/post-commit。推送失败时提交保留在本地，检查 git status -sb 后运行 git push origin main。此仓库的新克隆需在检查钩子后运行 git config --local core.hooksPath .githooks 才会启用同步。
