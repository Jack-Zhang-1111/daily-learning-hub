# Daily Learning Hub

跨平台 AI 对话知识整合系统

## 功能特性

- 📥 采集 Trae SOLO 对话数据（从 Snapshot Git 仓库）
- 🤖 使用 DeepSeek LLM 进行知识分类、抽取和 QA 生成
- 📄 生成 Word 格式的每日学习总结文档
- 🎨 现代化深色主题 UI

## 技术栈

- **前端**: React + TypeScript + Vite
- **后端**: Node.js + Express + TypeScript
- **数据库**: SQLite (better-sqlite3)
- **Git 操作**: simple-git
- **LLM**: DeepSeek API (OpenAI-compatible)
- **Word 生成**: docx

## 快速开始

### 1. 安装依赖

```bash
# 安装根目录依赖
npm install

# 安装前端依赖
cd client && npm install

# 安装后端依赖
cd ../server && npm install
```

### 2. 配置环境变量

编辑 `server/.env` 文件：

```env
PORT=3001
```

### 3. 启动开发服务器

```bash
# 在根目录运行
npm run dev
```

这将同时启动：
- 前端: http://localhost:5173
- 后端: http://localhost:3001

### 4. 配置应用

1. 打开浏览器访问 http://localhost:5173
2. 进入"设置"页面
3. 配置 DeepSeek API Key
4. 配置输出目录（可选）

### 5. 添加数据源

1. 进入"数据源"页面
2. 添加 Trae SOLO 数据源
3. 配置 Snapshot Git 仓库路径：
   ```
   C:\Users\{用户名}\AppData\Roaming\TRAE SOLO CN\ModularData\ai-agent\snapshot\{session_id}\v2
   ```

### 6. 采集数据

1. 进入"采集"页面
2. 点击"开始采集"
3. 等待解析完成

### 7. 生成文档

1. 进入"生成"页面
2. 点击"生成今日文档"
3. 等待处理完成
4. 在输出目录中找到生成的 Word 文档

## 项目结构

```
daily-learning-hub/
├── client/                    # 前端 React 应用
│   ├── src/
│   │   ├── components/        # UI 组件
│   │   ├── services/          # API 服务
│   │   ├── App.tsx            # 主应用组件
│   │   └── App.css            # 样式
│   └── package.json
├── server/                    # 后端 Node.js 应用
│   ├── src/
│   │   ├── adapters/          # 数据采集适配器
│   │   ├── parsers/           # 平台解析器
│   │   ├── processors/        # 处理层
│   │   ├── output/            # 输出层
│   │   ├── db/                # 数据库
│   │   ├── routes/            # API 路由
│   │   └── index.ts           # 入口文件
│   └── package.json
├── shared/                    # 共享类型
│   └── types.ts
└── package.json               # 根目录配置
```

## API 接口

- `GET /api/health` - 健康检查
- `GET /api/sources` - 获取数据源列表
- `POST /api/sources` - 创建数据源
- `POST /api/collect` - 执行采集
- `POST /api/generate` - 生成文档
- `GET /api/settings` - 获取设置
- `PUT /api/settings` - 更新设置

## 数据存储

所有数据存储在用户本地：

```
~/.daily-learning-hub/
├── config.json           # 应用配置
├── conversations.db      # SQLite 数据库
└── output/              # 输出目录
```

## 开发说明

### 后端开发

```bash
cd server
npm run dev
```

### 前端开发

```bash
cd client
npm run dev
```

### 构建生产版本

```bash
npm run build
```

## 注意事项

1. **API Key 安全**: DeepSeek API Key 存储在本地数据库中，不会上传到任何服务器
2. **数据隐私**: 所有对话数据仅在本地处理，不会上传到云端
3. **Git 仓库**: Trae SOLO 的 Snapshot 是标准 Git 仓库，可以直接读取

## 故障排除

### 1. 无法连接到后端

确保后端服务器正在运行：
```bash
cd server && npm run dev
```

### 2. 采集失败

检查数据源路径是否正确，确保 Git 仓库存在：
```bash
ls "C:\Users\{用户名}\AppData\Roaming\TRAE SOLO CN\ModularData\ai-agent\snapshot"
```

### 3. LLM 调用失败

在设置页面测试 LLM 连接，确保 API Key 正确。

## License

MIT
