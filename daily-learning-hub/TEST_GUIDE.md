# 测试指南

## 快速测试步骤

### 第 1 步：启动应用

打开两个终端窗口：

**终端 1 - 启动后端：**
```bash
cd "D:\Daily Learning\daily-learning-hub\server"
npm run dev
```

**终端 2 - 启动前端：**
```bash
cd "D:\Daily Learning\daily-learning-hub\client"
npm run dev
```

然后打开浏览器访问：http://localhost:5173

---

### 第 2 步：配置 DeepSeek API Key

1. 点击顶部导航栏的 **⚙️ 设置**
2. 填写以下信息：
   - **LLM API Key**: 你的 DeepSeek API Key（以 `sk-` 开头）
   - **LLM Base URL**: `https://api.deepseek.com/v1`（默认）
   - **LLM 模型**: `deepseek-chat`（默认）
   - **输出目录**: `D:\MySummaries`（或你想要的目录）
3. 点击 **保存设置**
4. 点击 **测试 LLM 连接** 验证 API Key 是否有效

---

### 第 3 步：添加数据源

1. 点击顶部导航栏的 **🔗 数据源**
2. 在"添加数据源"表单中填写：
   - **名称**: `我的 Trae SOLO`
   - **平台**: `Trae SOLO`
   - **类型**: `本地文件`
   - **文件路径**: Trae SOLO 的 Snapshot Git 仓库路径
3. 点击 **添加数据源**

**Snapshot 路径示例：**
```
C:\Users\Lenovo\AppData\Roaming\TRAE SOLO CN\ModularData\ai-agent\snapshot\6a316aec4d583eab121ca275\v2
```

> 💡 **提示**: `snapshot` 目录下有多个以 session_id 命名的子目录，每个都是一个 Git 仓库。你可以选择任意一个进行测试。

---

### 第 4 步：采集数据

1. 点击顶部导航栏的 **📥 采集**
2. 找到你添加的数据源
3. 点击 **开始采集**
4. 等待采集完成（会显示采集到的消息数量）

---

### 第 5 步：生成文档

1. 点击顶部导航栏的 **📄 生成**
2. 点击 **📄 生成今日文档**
3. 等待处理完成（可能需要 1-2 分钟，取决于消息数量）
4. 完成后会显示生成的文件路径
5. 去输出目录找到生成的 Word 文档

---

## 使用 curl 测试 API

如果你想直接测试后端 API，可以使用以下命令：

### 健康检查
```bash
curl http://localhost:3001/api/health
```

### 获取设置
```bash
curl http://localhost:3001/api/settings
```

### 更新设置（配置 API Key）
```bash
curl -X PUT http://localhost:3001/api/settings \
  -H "Content-Type: application/json" \
  -d '{"llmApiKey": "sk-your-api-key-here"}'
```

### 创建数据源
```bash
curl -X POST http://localhost:3001/api/sources \
  -H "Content-Type: application/json" \
  -d '{
    "name": "测试数据源",
    "platform": "trae-solo",
    "type": "local_file",
    "filePath": "C:\\Users\\Lenovo\\AppData\\Roaming\\TRAE SOLO CN\\ModularData\\ai-agent\\snapshot\\6a316aec4d583eab121ca275\\v2"
  }'
```

### 获取数据源列表
```bash
curl http://localhost:3001/api/sources
```

### 执行采集
```bash
curl -X POST http://localhost:3001/api/collect \
  -H "Content-Type: application/json" \
  -d '{"sourceId": "这里替换为实际的sourceId"}'
```

### 生成文档
```bash
curl -X POST http://localhost:3001/api/generate \
  -H "Content-Type: application/json" \
  -d '{"date": "2026-06-19"}'
```

### 获取统计信息
```bash
curl http://localhost:3001/api/generate/stats
```

---

## 常见问题

### Q: 采集失败，提示 "Source health check failed"
**A:** 检查文件路径是否正确，确保 Git 仓库存在：
```bash
ls "C:\Users\Lenovo\AppData\Roaming\TRAE SOLO CN\ModularData\ai-agent\snapshot"
```

### Q: LLM 调用失败
**A:** 
1. 确认 API Key 正确
2. 确认网络可以访问 DeepSeek API
3. 在设置页面点击"测试 LLM 连接"验证

### Q: 前端无法连接后端
**A:** 
1. 确认后端正在运行（http://localhost:3001/api/health 应该返回成功）
2. 检查是否有端口冲突

### Q: 生成的 Word 文档在哪里？
**A:** 默认在 `~/.daily-learning-hub/output/` 目录下，或你在设置中配置的输出目录。

---

## 测试数据

如果你想用测试数据验证流程，可以创建一个简单的测试文件：

1. 创建目录：`D:\test-data\`
2. 初始化 Git 仓库：
```bash
cd D:\test-data
git init
echo "test content v1" > test.txt
git add .
git commit -m "before-chat-turn-6a352703f71d623d715bcd29"
echo "test content v2" > test.txt
git add .
git commit -m "test content update"
```
3. 在数据源中添加路径：`D:\test-data`
4. 执行采集

---

## 下一步

测试完成后，你可以：
1. 添加更多数据源（其他 session）
2. 修改 LLM 模型（如果想用其他 OpenAI-compatible 的服务）
3. 调整输出格式（后续可扩展 Markdown、HTML、PDF）
