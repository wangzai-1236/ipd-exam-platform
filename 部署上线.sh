#!/bin/bash
# IPD 练考平台 · 一键上线脚本
# 用法：在本目录执行  bash 部署上线.sh
# 作用：提交本地改动 → 推到 GitHub → 触发 GitHub Actions → 自动调 Render Deploy Hook → 轮询线上确认生效
set -e

REPO_DIR="/Users/wangzainiunaiwangwangwang/Desktop/IPD云端部署包-最终版"
SRC_DIR="/Users/wangzainiunaiwangwangwang/Desktop/IPD考试与培训平台/app"
DST_DIR="/Users/wangzainiunaiwangwangwang/Desktop/比赛提交材料-最终版/03_应用展示/可运行Demo包"
ONLINE="https://ipd-exam-platform.onrender.com"

cd "$REPO_DIR"

echo "▌1/5 同步源文件到部署包与比赛包"
for part in public server data; do
  rsync -a --delete --exclude '.DS_Store' --exclude 'server.log' "$SRC_DIR/$part/" "$REPO_DIR/$part/"
done
rsync -a --delete --exclude '.DS_Store' --exclude 'server.log' "$SRC_DIR/public/" "$DST_DIR/public/"

echo "▌2/5 提交并推送"
git add -A
if git diff --cached --quiet; then
  echo "  没有需要提交的改动，跳过 push"
else
  git -c user.name=wangzai-1236 -c user.email=1903908177@qq.com commit -m "更新：$(date '+%Y-%m-%d %H:%M') 平台改动"
  GIT_TERMINAL_PROMPT=0 git push origin main
fi

echo "▌3/5 等待 GitHub Actions 触发 Render 部署（一般 20-40 秒）"
for i in $(seq 1 10); do
  sleep 8
  H=$(curl -s --max-time 20 "$ONLINE/styles.css" 2>/dev/null | grep -c "weak-row" || true)
  if [ "$H" -gt 0 ]; then
    echo "  ✓ 线上已包含最新构建"
    break
  fi
  echo "  等待中… ($i/10)"
done

echo "▌4/5 线上健康检查"
curl -s -o /dev/null -w "  首页 HTTP %{http_code}  耗时 %{time_total}s\n" --max-time 40 "$ONLINE/"
curl -s -o /dev/null -w "  登录页 HTTP %{http_code}\n" --max-time 40 "$ONLINE/login.html"

echo "▌5/5 完成"
echo "  公网地址：$ONLINE"
echo "  若线上未更新，去 Render Dashboard 点 Manual Deploy → Deploy latest commit"
