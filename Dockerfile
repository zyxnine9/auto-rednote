FROM node:22-slim

# 安装系统依赖（Playwright浏览器需要）
RUN apt-get update && apt-get install -y \
    wget \
    gnupg \
    && rm -rf /var/lib/apt/lists/*

# 安装 Playwright 浏览器后自动安装依赖
RUN npx playwright install chromium && npx playwright install-deps chromium

# 设置工作目录
WORKDIR /app

# 复制 package.json 和 package-lock.json
COPY package*.json ./

# 安装依赖（包括 devDependencies，因为需要 tsx 运行）
RUN npm ci --include=dev

# 安装 Playwright 浏览器
RUN npx playwright install chromium

# 复制源代码
COPY . .

# 暴露端口
EXPOSE 8080

# 启动命令 - 使用 tsx 运行源码
CMD ["npx", "tsx", "src/cli/index.ts", "serve"]
