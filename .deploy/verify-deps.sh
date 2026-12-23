#!/usr/bin/env bash
cd /var/www/cstudy
node -e "['express','dotenv','mysql2','express-mysql-session','bcryptjs','ejs','helmet','express-rate-limit','multer','nodemailer','marked','mammoth','mermaid','pinia'].forEach(function(m){require.resolve(m)});console.log('server deps OK')"
