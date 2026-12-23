#!/usr/bin/env bash
set -e
cd /var/www/cstudy

echo "=== clean node_modules ==="
rm -rf node_modules

echo "=== remove better-sqlite3 from package.json (runtime uses MySQL) ==="
node <<NODE
const fs=require('fs');
const p='package.json';
const pkg=JSON.parse(fs.readFileSync(p,'utf8'));
if(pkg.dependencies&&pkg.dependencies['better-sqlite3']){delete pkg.dependencies['better-sqlite3'];console.log('removed better-sqlite3');}
if(fs.existsSync('package-lock.json'))fs.unlinkSync('package-lock.json');
fs.writeFileSync(p,JSON.stringify(pkg,null,2));
console.log('package.json updated');
NODE

echo "=== npm mirror ==="
npm config set registry https://registry.npmmirror.com
npm config set disturl https://npmmirror.com/mirrors/node
npm config set python /usr/bin/python3

echo "=== install prod deps ==="
npm install --omit=dev --no-audit --no-fund --ignore-scripts 2>&1 | tail -30

echo "=== verify server deps ==="
node -e "['express','dotenv','mysql2','express-mysql-session','bcryptjs','ejs','helmet','express-rate-limit','multer','nodemailer'].forEach(m=>require.resolve(m));console.log('all server deps OK')"

echo "=== DONE INSTALL ==="
