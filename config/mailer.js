/**
 * 邮件发送服务
 * 使用 nodemailer 通过 SMTP 发送邮件（密码重置等）
 */
const nodemailer = require('nodemailer');

let transporter = null;

function getTransporter() {
  if (!transporter) {
    const host = process.env.SMTP_HOST;
    // 如果未配置 SMTP，创建一个不会真正发送的 transporter（日志记录）
    if (!host) {
      console.warn('[mailer] SMTP_HOST 未配置，邮件发送功能不可用');
      return null;
    }
    transporter = nodemailer.createTransport({
      host: host,
      port: parseInt(process.env.SMTP_PORT || '587', 10),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }
  return transporter;
}

/**
 * 发送欢迎注册邮件
 * @param {string} to - 收件人邮箱
 * @param {string} username - 用户名
 */
async function sendWelcomeEmail(to, username) {
  const transport = getTransporter();
  if (!transport) {
    console.log('[mailer] 欢迎邮件（SMTP 未配置，仅日志）:', { to, username });
    return;
  }
  await transport.sendMail({
    from: process.env.SMTP_FROM || '"研习室" <noreply@example.com>',
    to,
    subject: '研习室 · 谢谢你的加入，英语之旅自此开始',
    html: `
      <div style="margin:0; padding:28px 12px; background-color:#eef2f8; font-family:-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', Arial, sans-serif;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px; margin:0 auto;">
          <!-- 顶部标题区 -->
          <tr>
            <td align="center" style="padding:0 0 18px;">
              <span style="font-size:20px; font-weight:800; letter-spacing:2px; color:#2b3a55;">研习室</span>
            </td>
          </tr>

          <!-- 主内容卡片 -->
          <tr>
            <td bgcolor="#ffffff" style="border:1px solid #dde4ee; border-radius:12px; padding:34px 26px;">

              <!-- 引言 -->
              <div style="text-align:center; padding:0 0 22px;">
                <p style="margin:0; font-family:Georgia,'Times New Roman',serif; font-style:italic; font-size:20px; color:#3a4a61;">Every step counts.</p>
                <p style="margin:6px 0 0; font-size:13px; color:#82919f;">每一小步，都算数。</p>
              </div>

              <h1 style="margin:0 0 14px; font-size:21px; line-height:1.5; color:#1c2733;">${username}，欢迎你，<br/>欢迎加入研习室。</h1>
              <p style="margin:0 0 24px; font-size:15px; line-height:1.9; color:#4d5b6e;">这里是专为大家打造的<b style="color:#1c2733;">英语学习站点</b>。语法、词汇、真题，环环相扣。你会在这里，把每一个细节慢慢变成自己的语感。</p>

              <!-- 站点名片 -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px; border:1px solid #e6ecf4; background-color:#f7fafd;">
                <tr>
                  <td style="padding:16px 18px;">
                    <div style="font-size:14px; font-weight:700; color:#232f40;">英语语法 · 一站学到底</div>
                    <div style="font-size:12.5px; color:#7c8b9c; margin-top:4px;">登录后即可进入英语站点，开启你的学习之旅</div>
                  </td>
                </tr>
              </table>

              <!-- 可使用内容 -->
              <div style="font-size:13px; letter-spacing:1px; color:#9aa8b8; margin:0 0 8px;">在这里，你可以</div>
              <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
                <tr><td style="padding:4px 0; font-size:14.5px; color:#39485c;">— 系统研习<b style="color:#2b3a55;">语法</b>，理清句子逻辑</td></tr>
                <tr><td style="padding:4px 0; font-size:14.5px; color:#39485c;">— 日积月累积累<b style="color:#2b3a55;">词汇</b></td></tr>
                <tr><td style="padding:4px 0; font-size:14.5px; color:#39485c;">— 刷<b style="color:#2b3a55;">真题</b>、做练习，及时检验</td></tr>
              </table>

              <!-- 登录按钮（bulletproof） -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center" bgcolor="#4f8ef7" style="border-radius:10px;">
                    <a href="https://yanxishi.cn/login" style="display:block; padding:14px 0; width:100%; border-radius:10px; color:#ffffff; text-decoration:none; font-size:15px; font-weight:700; letter-spacing:.5px;">现在就开始学习</a>
                  </td>
                </tr>
              </table>
              <div align="center" style="margin-top:12px; font-size:12px; color:#82919f;"><a href="https://yanxishi.cn" style="color:#82919f; text-decoration:none;">www.yanxishi.cn</a></div>

              <!-- 落款 -->
              <div style="margin:24px 0 0; border-top:1px solid #eef2f8;"></div>
              <p style="margin:16px 0 0; text-align:center; font-size:13px; color:#6b7a8c; line-height:1.7;">愿你的英语，在日复一日里慢慢盛开。</p>
              <p style="margin:8px 0 0; text-align:center; font-size:12px; color:#a8b4c2;">本邮件由研习室自动发送。<br/>如果这不是你本人的操作，请忽略它。</p>
            </td>
          </tr>
        </table>
      </div>
    `,
  });
}

/**
 * 发送密码重置邮件
 * @param {string} to - 收件人邮箱
 * @param {string} resetLink - 重置链接
 */
async function sendResetEmail(to, resetLink) {
  const transport = getTransporter();
  if (!transport) {
    console.log('[mailer] 密码重置链接（SMTP 未配置，仅日志）:', resetLink);
    return;
  }
  await transport.sendMail({
    from: process.env.SMTP_FROM || '"研习室" <noreply@example.com>',
    to,
    subject: '研习室 - 密码重置',
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 480px; margin: 0 auto; padding: 20px;">
        <h2 style="color: #152238;">研习室 · 密码重置</h2>
        <p style="color: #667085; line-height: 1.6;">您请求了密码重置，请点击下方按钮设置新密码（链接 1 小时内有效）：</p>
        <a href="${resetLink}" style="display: inline-block; padding: 12px 28px; background: #f26b4f; color: white; text-decoration: none; border-radius: 8px; font-weight: 700; margin: 16px 0;">
          重置密码
        </a>
        <p style="color: #667085; line-height: 1.6;">或复制以下链接到浏览器：</p>
        <p style="color: #2b8c88; word-break: break-all; font-size: 13px;">${resetLink}</p>
        <p style="color: #98a1ab; font-size: 12px; margin-top: 24px;">如果这不是您本人的操作，请忽略此邮件。</p>
      </div>
    `,
  });
}

/**
 * 发送注册邮箱验证码
 * @param {string} to - 收件人邮箱
 * @param {string} code - 6 位数字验证码
 * @param {number} minutes - 有效分钟数
 */
async function sendVerifyCodeEmail(to, code, minutes) {
  const transport = getTransporter();
  if (!transport) {
    console.log('[mailer] 注册验证码（SMTP 未配置，仅日志）:', { to, code });
    return;
  }
  await transport.sendMail({
    from: process.env.SMTP_FROM || '"研习室" <noreply@example.com>',
    to,
    subject: '研习室 - 注册验证码',
    html: `
      <div style="margin:0; padding:28px 12px; background-color:#eef2f8; font-family:-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', Arial, sans-serif;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:460px; margin:0 auto;">
          <tr>
            <td align="center" style="padding:0 0 16px;">
              <span style="font-size:19px; font-weight:800; letter-spacing:2px; color:#2b3a55;">研习室</span>
            </td>
          </tr>
          <tr>
            <td bgcolor="#ffffff" style="border:1px solid #dde4ee; border-radius:12px; padding:30px 26px; text-align:center;">
              <p style="margin:0 0 18px; color:#5b6376; font-size:14px; line-height:1.7;">你正在注册研习室账号，验证码是：</p>
              <div style="font-size:34px; font-weight:800; letter-spacing:10px; color:#2b3a55; padding:10px 0 14px;">${code}</div>
              <p style="margin:0; color:#98a1ab; font-size:12.5px; line-height:1.7;">${minutes} 分钟内有效，只能使用一次。</p>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:16px 0 0;">
              <p style="margin:0; color:#98a1ab; font-size:12px; line-height:1.7;">如果这不是你本人的操作，忽略这封邮件即可。</p>
            </td>
          </tr>
        </table>
      </div>
    `,
  });
}

module.exports = { sendWelcomeEmail, sendResetEmail, sendVerifyCodeEmail };