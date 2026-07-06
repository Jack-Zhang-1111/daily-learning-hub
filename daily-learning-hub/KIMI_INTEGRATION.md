# Kimi 集成说明

## 概述

已成功将 Kimi 平台集成到 Daily Learning Hub 系统中，支持从 Kimi Desktop 的 JSONL 文件中采集和解析对话数据。

## 实现的功能

### 1. Kimi 适配器 (`server/src/adapters/KimiAdapter.ts`)

- 支持从 `%APPDATA%/kimi-desktop/daimon-share/daimon/runtime/kimi-code/home/` 目录读取数据
- 自动按时间范围筛选对话记录
- 支持多会话数据采集
- 健康检查功能验证数据目录有效性

### 2. Kimi 解析器 (`server/src/parsers/KimiParser.ts`)

- 解析 JSONL 格式的 `wire.jsonl` 文件
- 提取用户消息（`context.append_message` 类型）
- 提取助手消息（`context.append_loop_event` 类型的 `content.part`）
- 清理系统提示和 XML 标签

### 3. 前端 UI 更新

- 在 `SettingsPage.tsx` 中添加了 Kimi 平台选项（🌙）
- 更新了路径输入框的占位符文本
- 添加了 Kimi 数据目录的提示信息

### 4. 后端路由更新

- 在 `collect.ts` 中集成了 Kimi 适配器和解析器
- 根据平台类型自动选择对应的适配器和解析器

## 数据结构

### Kimi 数据目录结构

```
%APPDATA%/kimi-desktop/
└── daimon-share/
    └── daimon/
        └── runtime/
            └── kimi-code/
                └── home/
                    ├── session_index.jsonl  ← 会话索引
                    └── sessions/            ← 会话数据
                        └── {workspace}/
                            └── {session_id}/
                                ├── state.json
                                └── agents/main/wire.jsonl
```

### wire.jsonl 消息格式

```json
{"type":"context.append_message","message":{"role":"user","content":[{"type":"text","text":"..."}]},"time":1781787818182}
{"type":"context.append_loop_event","event":{"type":"content.part","part":{"type":"text","text":"..."}},"time":1781787818182}
```

### 消息格式

```typescript
interface UnifiedMessage {
  sourceId: string;
  platform: string;        // 'kimi'
  sessionId: string;
  timestamp: Date;
  role: 'user' | 'assistant';
  content: string;
  metadata: {
    model: string;
    sourceType: 'local_file';
    rawSize?: number;
  };
}
```

## 使用方法

### 1. 添加 Kimi 数据源

1. 打开 Daily Learning Hub 前端
2. 进入"设置"页面
3. 在"添加数据源"部分选择"🌙 Kimi"平台
4. 输入数据源名称
5. 路径自动填充为 `%APPDATA%\kimi-desktop`（通常不需要修改）
6. 点击"校验并添加"

### 2. 采集数据

1. 进入"工作台"页面
2. 选择 Kimi 数据源
3. 点击"开始采集"
4. 系统会自动扫描最近 7 天的对话记录

### 3. 生成文档

1. 采集完成后，点击"生成今日文档"
2. 系统会使用 LLM 对对话内容进行分类和总结
3. 生成 Word 格式的学习总结文档

## 技术细节

### 适配器工作流程

1. 查找 `%APPDATA%/kimi-desktop/daimon-share/daimon/runtime/kimi-code/home/` 目录
2. 读取 `session_index.jsonl` 获取会话列表
3. 遍历每个会话目录，读取 `state.json` 和 `wire.jsonl`
4. 按时间范围筛选会话
5. 返回原始数据

### 解析器工作流程

1. 解析 `wire.jsonl` 中的每一行
2. 提取 `context.append_message` 类型的用户消息
3. 提取 `context.append_loop_event` 类型的助手消息（`content.part`）
4. 清理内容格式，移除系统提示
5. 转换为统一消息格式

### 错误处理

- 数据目录不存在：抛出错误提示
- JSON 解析错误：忽略解析错误
- 内容为空：跳过该消息

## 测试结果

✅ 健康检查：成功验证 `%APPDATA%/kimi-desktop` 目录
✅ 数据采集：成功读取 2 个会话的数据
✅ 消息解析：成功解析 11 条对话消息
✅ 内容提取：正确识别用户问题和助手回答

## 与其他平台的对比

| 平台 | 数据格式 | 存储位置 | 读取方式 |
|------|----------|----------|----------|
| **Trae SOLO** | Git 仓库 | `~/.trae-cn/.../snapshot/` | `simple-git` |
| **WorkBuddy** | JSON 文件 | `~/.workbuddy/traces/` | 直接读取 JSON |
| **ZCode** | SQLite 数据库 | `~/.zcode/cli/db/db.sqlite` | `better-sqlite3` |
| **Kimi** | JSONL 文件 | `%APPDATA%/kimi-desktop/.../wire.jsonl` | 逐行解析 JSON |

## 注意事项

1. **数据隐私**：所有数据仅在本地处理，不会上传到云端
2. **文件锁定**：如果 Kimi 正在运行，某些文件可能被锁定
3. **时间范围**：默认采集最近 7 天的对话记录
4. **模型信息**：Kimi 的消息中没有模型信息，显示为 "unknown"

## 后续优化建议

1. 支持更细粒度的时间范围选择
2. 添加对话去重功能
3. 优化大文件处理性能
4. 支持更多 Kimi 消息类型
5. 添加对话分类和标签功能
