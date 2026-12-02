# IPD3.0 全员智能练考平台 · 云端部署包

零第三方依赖的 Node 原生服务，仅需 Node 18+。本包为最终版，代码与本地原项目一致。

## 一、本地验证

在本目录执行：

```
npm start
```

默认端口 3200，可用环境变量 `PORT` 覆盖。浏览器打开 `http://localhost:3200/`，登录后即可使用。

## 二、上传到 GitHub

1. 在 GitHub 新建一个仓库（建议 Public，Private 亦可），不要勾选初始化 README。
2. 在本目录执行（把 `你的仓库地址` 换成实际地址）：

```
git init
git add .
git commit -m "IPD3.0 智能练考平台"
git branch -M main
git remote add origin 你的仓库地址
git push -u origin main
```

## 三、部署到 Railway（推荐）

1. 登录 https://railway.app → New Project → Deploy from GitHub repo → 选刚建的仓库。
2. Railway 会自动识别 `package.json` 的 `start` 脚本运行 `node server/index.js`，无需改配置。
3. 生成公开链接：Settings → Networking → Generate Domain。
4. 端口由 Railway 自动注入 `PORT`，无需手动设置。
5. 数据说明：免费容器重启后 `data/*.json` 会还原为仓库初始版本（演示展示无影响）；需持久化可挂 Volume 到 `data/` 目录。

## 四、部署到 Render（备选）

1. 登录 https://render.com → New → Web Service → 选该仓库。
2. Runtime 选 Node；Build Command 留空（零依赖无需安装）；Start Command 填 `node server/index.js`。
3. 免费层会休眠，首次访问需等待唤醒。数据持久化同 Railway。

## 五、云端功能说明

- 核心功能（练习、章节、考试、闯关、看板、成员管理）完全可用。
- AI 出题：未配置 LLM 密钥时自动用离线事实引擎，功能不受影响。
- PDF OCR：需要 Python 环境；云端无 Python 时该功能优雅降级，不影响其它功能。
- 演示账号见登录页；数据文件在 `data/`，如需重置直接改对应 JSON。
