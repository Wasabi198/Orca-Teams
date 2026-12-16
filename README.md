# Orca Teams

0.1.2 预览版，按项目组织 Bot 的 Windows 桌面定制版，当前适配 Orca 1.4.310。每个项目可展开群聊、成员和工作区。在同一侧栏里可以管理共享成员、套用岗位模板，并把需求交给指定秘书。

## 试用

从 0.1.1 更新时，保存当前工作，从托盘完全退出旧定制版后，再通过原来的启动脚本打开新版。原窗口内点重试仍加载旧副本。资料路径保持不变。

已经在本机生成桌面副本时，双击 [Start-Teams.cmd](Start-Teams.cmd)。启动器直接使用 Windows 自带的 Windows PowerShell 5.1，无需单独安装 PowerShell 7 或配置 PATH。默认在 .local/profile 中保留一套独立的 Orca 状态，首次打开可能需要登录并添加项目。Git 和系统账号登录环境可能沿用电脑设置。请保留 .local 下的目录结构，直接运行内部 EXE 会跳过启动脚本的资料目录设置。

1. 打开 Bots 功能。用「项目与团队」旁的加号添加 Orca 项目。右上方「原生」可切回原有侧栏，需要时再切回「项目视图」。
2. 项目右侧点「···」，选择「批量归类已有团队」。先输入团队名前缀，再勾选筛选结果。选择批量移入，或保留原归属并共享。群聊作为独立的一项，可与成员一起勾选。
3. 拖到项目标题可改变分类，按住 Ctrl 拖动保留原归属。右键成员可多选项目。共享成员会显示在两个项目和公共助手下。所有引用打开同一份聊天。重命名仅影响本机显示。
4. 从项目菜单选择「从模板建组」。默认包含 11 岗。每行用竖线分隔岗位和职责，改名保存可建立自定义模板。预览名单，核对项目与前缀，再确认建组。只在匹配的本机项目上创建 Codex Bot，可选建立群聊和安装岗位技能。重名会中止。遇到中断，保留同一项目、前缀和岗位重新执行，程序会核对本机记录，跳过可确认的既有成员。
5. 在项目菜单指定项目秘书。点顶部「总秘书」可指定本机 Bot 或新建一个。汇总只读取当前侧栏状态。给总秘书的草稿含各项目计数，给项目秘书的草稿只含对应项目和亲自输入的需求。打开前请保存原有草稿。由使用者在原生聊天里发送。

分类或共享不变更 Orca 的项目权限、群聊成员、磁盘目录或长期记忆。需要独立记忆时请分别创建成员。侧栏分类、模板、创建回执和折叠状态保存在当前客户端本地。分组数据不会同步到 GitHub。跨设备同步和无人值守派单没有启用。

## 从源码生成

本机需已安装 Windows 版 Orca 1.4.310、Python 3.12、Node 22 和系统自带的 Windows PowerShell 5.1。测试需要 Chrome 或 Edge。请保留至少 1.2 GiB 空间用于生成副本，日常使用和构建其他大型工程需另留余量。

```powershell
python -B scripts/build.py --check
python -B scripts/build.py
.\Start-Teams.cmd --check
node --test test/*.test.mjs
python -B test/screen.py
python -B test/renderer.py
python -B test/desktop.py
```

[组装脚本](scripts/build.py)读取本机安装和三个渲染模块的 SHA-256 指纹，将运行文件部署到本地 .local/desktop-v012，在副本内扩展渲染层并同步生成 ASAR 文件清单和分块哈希。存在旧副本时，校验一致的静态文件在两版之间用 NTFS 硬链接共享，不能就地编辑这些文件。独立保存三个有改动的包文件，旧版仍可保留。不会覆盖原版，不包含自动升级配置。此版本依赖指定构建的内部接口。上游改变后应重新确认入口、项目绑定、文件接口和权限并复测。不要在桌面副本运行中重新组装。

如需使用已有团队，请先保存工作、备份资料并完全退出两版 Orca。可以在明确指定资料根路径后运行 `.\Start-Teams.cmd --existing "<资料根目录>"`。此选项要求已有 profile、home/.orca、Roaming、Local 和 temp，使用原有资料，应用可能写入正常使用状态。独立试用不需要这个选项。

## Git 同步

仓库只跟踪定制代码、脚本、测试和说明。已安装的版本、团队数据、运行目录和本地预览均留在本机。仅针对本仓库的 main，提交完成后由 [.githooks/post-commit](.githooks/post-commit) 立即正常推送到指定私有仓库。网络或身份验证失败会保留本地提交。检查 `git status -sb`，必要时执行 `git push origin main`。没有文件监控或后台定时器。新克隆需审阅后运行 `git config --local core.hooksPath .githooks` 启用。

[验证范围及维护说明](docs/verification.md) · [上游 Orca](https://github.com/stablyai/orca) · [上游许可](https://github.com/stablyai/orca/blob/main/LICENSE)
