// 临时邮件发送测试：加载根目录 .env 并直接调用 mailer.sendWelcomeEmail
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { sendWelcomeEmail } = require(path.join(__dirname, '..', 'config', 'mailer'));

(async () => {
  console.log('SMTP_HOST =', process.env.SMTP_HOST);
  console.log('SMTP_PORT =', process.env.SMTP_PORT, 'SECURE =', process.env.SMTP_SECURE);
  try {
    await sendWelcomeEmail('3388687741@qq.com', '测试用户');
    console.log('发送调用完成（无异常）');
  } catch (e) {
    console.error('发送失败:', e.message);
    if (e && e.response) console.error('SMTP 错误详情:', e.response);
    process.exit(1);
  }
})();