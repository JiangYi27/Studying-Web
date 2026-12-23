#!/usr/bin/env bash
mysql -h 127.0.0.1 -u cstudy -pcstudy@2026Db! cstudy -e "SHOW COLUMNS FROM accounts LIKE 'avatar';"
echo '--- accounts snippet ---'
mysql -h 127.0.0.1 -u cstudy -pcstudy@2026Db! cstudy -e "SELECT username, role, display_name, (avatar IS NOT NULL) AS has_av FROM accounts ORDER BY id;"