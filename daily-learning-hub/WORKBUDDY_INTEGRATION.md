# WorkBuddy 集成说明

## 概述

已成功将 WorkBuddy 平台集成到 Daily Learning Hub 系统中，支持从 WorkBuddy 的对话轨迹中采集和解析对话数据。

## 实现的功能

### 1. WorkBuddy 适配器 (`server/src/adapters/WorkBuddyAdapter.ts`)

- 支持从 `~/.workbuddy/traces/` 目录扫描对话轨迹
- 自动按时间范围筛选对话记录
- 支持多会话数据采集
- 健康检查功能验证数据目录有效性

### 2. WorkBuddy 解析器 (`server/src/parsers/WorkBuddyParser.ts`)

- 解析 WorkBuddy 的 JSON 轨迹文件
- 提取用户和助手的对话消息
- 支持多种消息格式（字符串和数组）
- 清理系统提示和 XML 标签
- 优雅处理 JSON 解析错误，支持部分内容提取

### 3. 类型定义更新

- 在 `shared/types.ts` 和 `server/src/types/index.ts` 中添加了 `Platform` 类型
- 支持 `'trae-solo' | 'workbuddy' | 'other'` 平台类型

### 4. 前端 UI 更新

- 在 `SettingsPage.tsx` 中添加了 WorkBuddy 平台选项
- 更新了路径输入框的占位符文本
- 添加了 WorkBuddy 数据目录的提示信息

### 5. 后端路由更新

- 在 `collect.ts` 中集成了 WorkBuddy 适配器和解析器
- 根据平台类型自动选择对应的适配器和解析器

## 数据结构

### WorkBuddy 数据目录结构

```
~/.workbuddy/
├── sessions/          # 会话元数据 (JSON)
├── traces/            # 对话轨迹 (JSON)
│   └── {pid}/
│       └── trace_{id}.json
├── workbuddy.db       # SQLite 数据库
└── ...
```

### 轨迹文件格式

每个轨迹文件包含：
- `trace`: 轨迹元数据（ID、时间、模型信息等）
- `spans`: 对话跨度数组，包含生成的消息内容

### 消息格式

```typescript
interface UnifiedMessage {
  sourceId: string;
  platform: string;        // 'workbuddy'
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

### 1. 添加 WorkBuddy 数据源

1. 打开 Daily Learning Hub 前端
2. 进入"设置"页面
3. 在"添加数据源"部分选择"💼 WorkBuddy"平台
4. 输入数据源名称
5. 路径自动填充为 `%USERPROFILE%\.workbuddy`（通常不需要修改）
6. 点击"校验并添加"

### 2. 采集数据

1. 进入"工作台"页面
2. 选择 WorkBuddy 数据源
3. 点击"开始采集"
4. 系统会自动扫描最近 24 小时的对话记录

### 3. 生成文档

1. 采集完成后，点击"生成今日文档"
2. 系统会使用 LLM 对对话内容进行分类和总结
3. 生成 Word 格式的学习总结文档

## 技术细节

### 适配器工作流程

1. 扫描 `~/.workbuddy/traces/` 目录
2. 遍历所有 PID 子目录
3. 读取每个轨迹文件（`trace_*.json`）
4. 按时间范围筛选轨迹
5. 返回原始轨迹数据

### 解析器工作流程

1. 解析轨迹文件中的 `spans` 数组
2. 查找 `type: 'generation'` 的跨度
3. 提取 `toolInput` 中的对话消息
4. 过滤系统消息，清理内容格式
5. 转换为统一消息格式

### 错误处理

- JSON 解析错误：使用部分内容提取方法
- 文件读取错误：记录警告并跳过
- 路径验证：检查目录结构有效性

## 测试结果

✅ 健康检查：成功验证 `~/.workbuddy` 目录
✅ 数据采集：成功扫描 12 个轨迹目录，找到 2 个有效轨迹
✅ 消息解析：成功解析 12 条对话消息
✅ 内容提取：正确识别用户问题和助手回答

## 注意事项

1. **数据隐私**：所有数据仅在本地处理，不会上传到云端
2. **文件锁定**：如果 WorkBuddy 正在运行，某些轨迹文件可能被锁定
3. **时间范围**：默认采集最近 24 小时的对话记录
4. **模型信息**：从轨迹元数据中提取模型信息，如果缺失则显示 "unknown"

## 后续优化建议

1. 支持更细粒度的时间范围选择
2. 添加对话去重功能
3. 优化大文件处理性能
4. 支持更多 WorkBuddy 消息类型
5. 添加对话分类和标签功能
