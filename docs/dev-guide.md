# 本地开发指南

## 环境要求

- Node.js 18+（推荐 20）

## 1. 拉取代码

```bash
git clone https://github.com/sergio1990943/project-collab.git
cd project-collab
```

## 2. 安装依赖

```bash
# 后端
cd web/server
npm install

# 前端
cd ../client
npm install
```

## 3. 配置环境变量

```bash
cd web/server
cp .env.example .env
```

编辑 `.env`，填入你的火山引擎 API Key（找项目负责人要）：

```
AI_PROVIDER=volcengine
ARK_API_KEY=填入你的key
ARK_MODEL=doubao-seed-2-0-lite-260215
ARK_BASE_URL=https://ark.cn-beijing.volces.com/api/v3
PORT=3000
KNOWLEDGE_BASE_PATH=./data/knowledge
```

## 4. 启动服务

需要开**两个终端窗口**：

**终端 1 — 后端：**
```bash
cd web/server
npm run dev
```

**终端 2 — 前端：**
```bash
cd web/client
npm run dev
```

## 5. 访问

浏览器打开 `http://localhost:5173`

## 6. 提交代码

```bash
git add .
git commit -m "描述你改了什么"
git push
```

## 7. 部署到服务器

```bash
# 1. 本地构建前端
cd web/client
npx vite build
git add . && git commit -m "构建前端" && git push

# 2. 服务器上拉取并重启
ssh root@124.156.197.247
cd /root/project-collab
git pull
kill $(lsof -ti:80) 2>/dev/null
nohup node web/server/src/index.js > /tmp/project-collab.log 2>&1 &
```
