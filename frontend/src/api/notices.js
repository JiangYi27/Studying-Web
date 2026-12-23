/**
 * 功能更新公告（用户端）
 *
 * 公告由管理后台维护，这里负责拉取当前站点可见的已发布公告。
 * 已读状态不落库，按 `${id}@${revision}` 记在本地：
 * 后台勾选「重新推送」会让 revision +1，已读过的用户就会再看一次。
 */
import http from '@/api/http';
import { isNoticeSeen, addNoticeSeen } from '@/lib/userPrefs';

export const NOTICE_SEEN_PREFIX = 'c_notice_seen_';

function seenKey(n) {
  return `${n.id}@${n.revision}`;
}

/**
 * 是否已读。
 * 2026-10-08 起**跨设备同步**（存进 user-data 的 `noticeSeen`）——
 * 原来只记在本机，换设备/清缓存后会把看过的公告再弹一遍。
 * ⚠️ 仍兼容旧的本地键：老用户本机那份记录不能作废，否则历史公告会全部重弹。
 */
function isSeen(n) {
  const k = seenKey(n);
  if (isNoticeSeen(k)) return true;
  try { return localStorage.getItem(NOTICE_SEEN_PREFIX + k) === '1'; } catch (_) { return false; }
}

export function markNoticeSeen(n) {
  if (!n) return;
  const k = seenKey(n);
  addNoticeSeen(k); // 新通道：本地 + 云端（累积取并集）
  try { localStorage.setItem(NOTICE_SEEN_PREFIX + k, '1'); } catch (_) { /* 兼容旧键，写失败无妨 */ }
}

/** 后端字段 → 弹窗展示结构 */
function normalize(n) {
  const date = n.publishedAt || n.createdAt || '';
  return {
    id: n.id,
    revision: Number(n.revision) || 1,
    tag: n.tag || '功能更新',
    title: n.title || '',
    desc: n.summary || '',
    items: Array.isArray(n.items) ? n.items : [],
    cta: n.ctaLabel && n.ctaTo ? { label: n.ctaLabel, to: n.ctaTo } : null,
    tip: n.tip || '',
    date: String(date).slice(0, 10),
  };
}

/** 拉取当前站点下未读的公告（最新在前）；接口不可用时静默返回空数组 */
export async function fetchUnseenNotices() {
  try {
    const data = await http('/api/notices');
    const list = (data && data.notices) || [];
    return list.map(normalize).filter((n) => n.title && !isSeen(n));
  } catch (_) {
    return [];
  }
}