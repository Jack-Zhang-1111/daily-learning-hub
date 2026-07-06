# ZCode 集成说明

## 概述

已成功将 ZCode 平台集成到 Daily Learning Hub 系统中，支持从 ZCode 的 SQLite 数据库中采集和解析对话数据。

## 实现的功能

### 1. ZCode 适配器 (`server/src/adapters/ZCodeAdapter.ts`)

- 支持从 `~/.zcode/cli/db/db.sqlite` 数据库读取对话数据
- 自动按时间范围筛选对话记录
- 支持多会话数据采集
- 健康检查功能验证数据库文件有效性

### 2. ZCode 解析器 (`server/src/parsers/ZCodeParser.ts`)

- 解析 SQLite 数据库中的 `session`、`message` 和 `part` 表
- 提取用户和助手的对话消息
- 支持多种内容类型（text、reasoning）
- 清理系统提示和 XML 标签

### 3. 前端 UI 更新

- 在 `SettingsPage.tsx` 中添加了 ZCode 平台选项（🧩）
- 更新了路径输入框的占位符文本
- 添加了 ZCode 数据目录的提示信息

### 4. 后端路由更新

- 在 `collect.ts` 中集成了 ZCode 适配器和解析器
- 根据平台类型自动选择对应的适配器和解析器

## 数据结构

### ZCode 数据目录结构

```
~/.zcode/
└── cli/
    └── db/
        └── db.sqlite       ← SQLite 数据库
```

### 数据库表结构

- `session`: 会话信息（ID、标题、目录、时间等）
- `message`: 消息记录（ID、会话ID、时间、角色等）
- `part`: 消息部分内容（ID、消息ID、类型、文本等）

### 消息格式

```typescript
interface UnifiedMessage {
  sourceId: string;
  platform: string;        // 'zcode'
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

### 1. 添加 ZCode 数据源

1. 打开 Daily Learning Hub 前端
2. 进入"设置"页面
3. 在"添加数据源"部分选择"🧩 ZCode"平台
4. 输入数据源名称
5. 路径自动填充为 `%USERPROFILE%\.zcode`（通常不需要修改）
6. 点击"校验并添加"

### 2. 采集数据

1. 进入"工作台"页面
2. 选择 ZCode 数据源
3. 点击"开始采集"
4. 系统会自动扫描最近 24 小时的对话记录

### 3. 生成文档

1. 采集完成后，点击"生成今日文档"
2. 系统会使用 LLM 对对话内容进行分类和总结
3. 生成 Word 格式的学习总结文档

## 技术细节

### 适配器工作流程

1. 查找 `~/.zcode/cli/db/db.sqlite` 数据库文件
2. 查询时间范围内的会话记录
3. 获取会话的消息和部分内容
4. 返回原始数据

### 解析器工作流程

1. 解析 `session` 表获取会话信息
2. 解析 `message` 表获取消息记录
3. 解析 `part` 表获取内容（text、reasoning 类型）
4. 清理内容格式，移除系统提示
5. 转换为统一消息格式

### 错误处理

- 数据库文件不存在：抛出错误提示
- JSON 解析错误：忽略解析错误
- 内容为空：跳过该消息

## 测试结果

✅ 健康检查：成功验证 `~/.zcode` 目录和数据库文件
✅ 数据采集：成功读取 2 个会话的数据
✅ 消息解析：成功解析 140 条对话消息
✅ 内容提取：正确识别用户问题和助手回答

## 与其他平台的对比

| 平台 | 数据格式 | 存储位置 | 读取方式 |
|------|----------|----------|----------|
| **Trae SOLO** | Git 仓库 | `~/.trae-cn/.../snapshot/` | `simple-git` 读取 commit/diff |
| **WorkBuddy** | JSON 文件 | `~/.workbuddy/traces/` | 直接读取 JSON |
| **ZCode** | SQLite 数据库 | `~/.zcode/cli/db/db.sqlite` | `better-sqlite3` 读取 |

## 注意事项

1. **数据隐私**：所有数据仅在本地处理，不会上传到云端
2. **数据库锁定**：如果 ZCode 正在运行，数据库可能被锁定
3. **时间范围**：默认采集最近 24 小时的对话记录
4. **模型信息**：从消息元数据中提取模型信息，如果缺失则显示 "unknown"

## 后续优化建议

1. 支持更细粒度的时间范围选择
2. 添加对话去重功能
3. 优化大数据库处理性能
4. 支持更多 ZCode 消息类型
5. 添加对话分类和标签功能
