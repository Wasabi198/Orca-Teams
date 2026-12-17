# 离线导入本机 Codex Bot

工具适用于 Windows、Python 3.12 和 Orca Teams 0.2.1 基于 Orca 1.4.310 的本地默认资料。已绑定的团队中需有原生 Bots 工作区组、标准的 AGENTS.md 模板和已就绪的本机项目。脚本只访问启动器绑定的团队。含扩展成员排序、共享发布记录或更新版本成员的名单暂不支持。

## 整理与审查

1. 在仓库和 Orca 资料目录以外使用受限的私人文件夹。先备份团队资料和项目分类，退出正在读写这套资料的应用及后台服务。导入完成前不要打开其他 Orca 入口。
2. 按清单顺序创建 1、2 等编号文件夹。每个文件夹放 SOUL.md、MEMORY.md，可选 memory 下的 Markdown 和 skills 下每项技能的完整目录。只保留一个有效版本的技能。将旧设备路径换成本机路径，或记录缺少的外部依赖。
3. 审核全部正文、代码、图片、许可证、路径和调用的服务。删除会话凭证、密钥、Cookie、旧账户信息及不可信文件。脚本中的粗略匹配无法识别所有敏感数据。导入不执行包里的代码，后续使用技能可能执行脚本。
4. 在编号文件夹旁准备 UTF-8 的 manifest.json。以下为虚构示例。分别用 Get-FileHash 对审核后的文件计算 SHA-256，填写小写十六进制摘要。项目名称和路径必须与现有绑定完全一致。

```json
{
  "project": "示例",
  "path": "D:\\Example",
  "bots": [
    {
      "name": "示例成员",
      "avatar": "mascot:A1",
      "files": {
        "SOUL.md": "<sha256>",
        "MEMORY.md": "<sha256>",
        "skills/example/SKILL.md": "<sha256>"
      }
    }
  ]
}
```

## 执行与复核

先在仓库根目录预检。为备份指定一个尚不存在的目录，确保其父目录只允许本机授权用户访问。校验清单摘要后再执行写入。

```powershell
python -B scripts/import_bots.py D:\Private\manifest.json D:\Private\backup
python -B scripts/import_bots.py D:\Private\manifest.json D:\Private\backup --apply <清单摘要>
python -B test/import_bots.py
```

预检不写入名单。正式导入基于 SQLite 离线迁移，使用本地新 ID、原生吉祥物和两个指向各自技能目录的 Windows 联接点。脚本先备份 profile-state.db 并记录计划新增项，再以独占创建方式准备新文件，最后在一个事务中更新 bots 和 folderWorkspaces 两个域的内容、修订号和摘要。项目归属沿用 projectId。不会新建群聊、模拟历史会话、触发首次聊天或修改侧栏的手工分类。重名会中止。

完成后用日常入口核对成员、所属项目、头像、角色和技能。若中途失败，先核对数据库及 additions.json。未注册的目录可能保留在磁盘上。确认 ID、路径和内容后再单独处理，不能按目录编号批量删除。需要撤回时优先在 Orca 中按新增 ID 确认成员并逐一管理。只有在所有进程退出、没有后续写入并已另存当前数据时才考虑整库回退，恢复时须同时处理 SQLite 日志文件。不要把备份、清单或 Bot 文件提交到版本库。
