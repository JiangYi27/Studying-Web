#!/usr/bin/env bash
set +e
cd /var/www/cstudy || exit 1
echo "===== 后端文件哈希/存在性 ====="
for f in routes/admin/users.js routes/admin/extensions.js routes/admin/index.js routes/admin/content.js routes/admin/sites.js routes/admin/quizzes.js routes/admin/system.js routes/admin/auth.js routes/authRouter.js config/index.js models/extensionModel.js utils/response.js middleware/requireAdmin.js scripts/set-nonadmin-grammar.js; do
  if [ -f "$f" ]; then echo "$f MD5=$(md5sum "$f" | cut -d' ' -f1)"; else echo "$f [缺失]"; fi
done
echo "===== 关键环境（脱敏） ====="
grep -E '^(PORT|DB_HOST|DB_NAME)=' .env 2>/dev/null
echo "SESSION_SECRET长度=$(grep '^SESSION_SECRET' .env 2>/dev/null | awk -F= '{print length($2)}')"
echo "===== 运行时 ====="
node -v
pm2 pid cstudy >/dev/null 2>&1 && pm2 describe cstudy | grep -E 'script path|exec cwd|status' | head -5
echo "===== nginx 受理 ====="
nginx -T 2>/dev/null | awk '/server_name yanxishi.cn/{f=1} f&&/root |proxy_pass |listen /{print} f&&/}/{exit}'
echo "===== dist 是否存在 ====="
ls -d public/dist 2>/dev/null && ls public/dist/admin*.html 2>/dev/null | head