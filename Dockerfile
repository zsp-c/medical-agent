# 生产镜像：前端 Vite 构建产物 + FastAPI 同源托管（blitz.cloud / 任意 Docker 平台）
FROM node:20-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    SERVER_HOST=0.0.0.0 \
    GRAPH_BACKEND=auto \
    SQLITE_PATH=/data/app.db \
    CHROMA_DIR=/data/chroma \
    UPLOAD_DIR=/data/uploads \
    USER_DB_PATH=/data/server.db

WORKDIR /app
COPY pyproject.toml ./
COPY app ./app
COPY server ./server
COPY skills ./skills
COPY data/sample_graph.csv ./data/sample_graph.csv
RUN pip install .

# 前端构建产物：server/main.py 会挂载 /app/frontend/dist
COPY --from=web /web/dist ./frontend/dist

# 运行期数据（SQLite / Chroma / 上传文件）落在这里，平台持久化目录也挂到 /data
RUN mkdir -p /data
VOLUME ["/data"]

EXPOSE 8080
CMD ["sh", "-c", "uvicorn server.main:app --host 0.0.0.0 --port ${PORT:-8080}"]
