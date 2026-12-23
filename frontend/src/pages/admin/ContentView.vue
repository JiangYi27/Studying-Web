<template>
  <div class="content-view">
    <div class="page-head">
      <div>
        <span class="eyebrow">Knowledge</span>
        <h1>内容管理</h1>
        <p>维护各站点知识库的章节与小节，支持 Markdown 实时预览</p>
      </div>
      <div class="panel-tools">
        <div class="site-switch">
          <button
            v-for="s in siteStore.sites" :key="s.key"
            class="site-pill" :class="{ active: site === s.key }"
            @click="switchSite(s.key)"
          >{{ s.name }}</button>
        </div>
        <button class="btn btn-primary" @click="openNewSection">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-file-circle-plus"/></svg>新建小节
        </button>
      </div>
    </div>

    <div class="content-layout">
      <!-- 章节树 -->
      <aside class="chapter-panel panel">
        <div class="panel-header">
          <div class="panel-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-list-ul"/></svg>章节目录</div>
          <button class="btn btn-ghost btn-sm" @click="openNewChapter" title="新建章节">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-folder-plus"/></svg>
          </button>
        </div>
        <div class="chapter-list">
          <div v-if="loading" class="panel-body">
            <div v-for="i in 6" :key="i" class="skeleton" style="height: 38px; margin-bottom: 8px"></div>
          </div>
          <template v-else>
            <div v-for="ch in chapters" :key="ch.name" class="chapter-item" :class="{ open: openChapters.has(ch.name) }">
              <div class="chapter-head">
                <button class="chapter-main" @click="toggleChapter(ch.name)">
                  <svg class="ui-svg chapter-arrow" aria-hidden="true"><use href="/icons/nav-icons.svg#i-chevron-right"/></svg>
                  <svg class="ui-svg chapter-folder" aria-hidden="true"><use href="/icons/nav-icons.svg#i-folder"/></svg>
                  <span class="chapter-name" :title="ch.title">{{ ch.title }}</span>
                  <span class="chapter-count">{{ ch.sections.length }}</span>
                </button>
                <button class="ch-act" @click="openChapterRename(ch)" title="重命名章节"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-pen"/></svg></button>
                <button class="ch-act danger" @click="removeChapter(ch)" title="删除章节"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-trash"/></svg></button>
              </div>
              <div class="section-list">
                <div
                  v-for="sec in ch.sections" :key="sec.name"
                  class="section-row" :class="{ active: currentFile && currentFile.chapter === ch.name && currentFile.file === sec.name }"
                >
                  <button class="section-item" @click="openFile(ch.name, sec.name)">
                    <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-file-lines"/></svg>
                    <span class="section-name">{{ sec.title }}</span>
                  </button>
                  <button class="sec-act" @click="openSectionRename(ch, sec)" title="重命名小节" :disabled="!sec.name.endsWith('.md')"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-pen"/></svg></button>
                  <button class="sec-act" @click="openSectionMove(ch, sec)" title="移动小节" :disabled="!sec.name.endsWith('.md')"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-right-left"/></svg></button>
                </div>
                <p v-if="!ch.sections.length" class="section-empty">暂无小节</p>
              </div>
            </div>
            <div v-if="!chapters.length" class="empty-state">
              <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-folder-open"/></svg><p>该站点暂无章节</p>
            </div>
          </template>
        </div>
      </aside>

      <!-- 编辑区 -->
      <div class="editor-panel panel">
        <template v-if="currentFile">
          <div class="panel-header">
            <div class="panel-title">
              <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-file-lines"/></svg>
              <span class="editor-file">{{ currentFile.file }}</span>
              <span v-if="dirty" class="tag tag-orange"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-pen"/></svg>未保存</span>
            </div>
            <div class="panel-tools">
              <div class="mode-switch">
                <button class="mode-btn" :class="{ active: mode === 'edit' }" @click="mode = 'edit'">编辑</button>
                <button class="mode-btn" :class="{ active: mode === 'split' }" @click="mode = 'split'">分屏</button>
                <button class="mode-btn" :class="{ active: mode === 'preview' }" @click="mode = 'preview'">预览</button>
              </div>
              <button class="btn btn-primary btn-sm" :disabled="saving" @click="saveFile">
                <svg class="ui-svg" :class="{ 'ui-spin': saving }" aria-hidden="true"><use :href="iconHref(saving ? 'circle-notch' : 'floppy-disk')"/></svg>
                {{ saving ? '保存中…' : '保存' }}
              </button>
              <button class="btn btn-ghost btn-sm danger" @click="removeFile" title="删除小节">
                <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-trash"/></svg>
              </button>
            </div>
          </div>

          <div class="editor-body" :class="'mode-' + mode">
            <textarea
              v-show="mode !== 'preview'"
              v-model="draft"
              class="editor-textarea"
              spellcheck="false"
              @input="dirty = draft !== original"
            ></textarea>
            <div v-show="mode !== 'edit'" class="editor-preview md-body" v-html="previewHtml"></div>
          </div>

          <div class="editor-foot">
            <span><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-font"/></svg>{{ draft.length }} 字符</span>
            <span><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-code"/></svg>{{ draft.split('\n').length }} 行</span>
            <span v-if="lastSaved"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-check"/></svg>保存于 {{ lastSaved }}</span>
          </div>
        </template>

        <div v-else class="editor-placeholder">
          <div class="placeholder-art">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-pen-nib"/></svg>
          </div>
          <h3>选择左侧小节开始编辑</h3>
          <p>或点击右上角「新建小节」添加内容</p>
        </div>
      </div>
    </div>

    <!-- 新建章节弹窗 -->
    <div v-if="chapterModal.show" class="modal-mask" @click.self="chapterModal.show = false">
      <div class="modal">
        <div class="modal-head">
          <h3>{{ chapterModal.mode === 'rename' ? '重命名章节' : '新建章节' }} · {{ siteName }}</h3>
          <button class="modal-close" @click="chapterModal.show = false"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
        </div>
        <div class="modal-body">
          <div class="field">
            <label>{{ chapterModal.mode === 'rename' ? '新章节名称' : '章节名称' }}</label>
            <input v-model.trim="chapterModal.name" class="input" placeholder="如：从句（简洁中文名即可）" @keyup.enter="saveNewChapter" />
            <span class="hint">章节顺序由各章 _meta.md 的 chapterOrder 决定</span>
          </div>
        </div>
        <div class="modal-foot">
          <button class="btn btn-secondary" @click="chapterModal.show = false">取消</button>
          <button class="btn btn-primary" :disabled="chapterModal.saving" @click="saveNewChapter">{{ chapterModal.mode === 'rename' ? '保存' : '创建' }}</button>
        </div>
      </div>
    </div>

    <!-- 重命名小节弹窗 -->
    <div v-if="sectionRename.show" class="modal-mask" @click.self="sectionRename.show = false">
      <div class="modal">
        <div class="modal-head">
          <h3>重命名小节 · {{ sectionRename.chapter }}</h3>
          <button class="modal-close" @click="sectionRename.show = false"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
        </div>
        <div class="modal-body">
          <div class="field">
            <label>新小节文件名</label>
            <input v-model.trim="sectionRename.name" class="input" placeholder="如：名词性从句（自动补 .md）" @keyup.enter="saveSectionRename" />
            <span class="hint">序号决定小节在章节内的排序；仅支持 .md 文件</span>
          </div>
        </div>
        <div class="modal-foot">
          <button class="btn btn-secondary" @click="sectionRename.show = false">取消</button>
          <button class="btn btn-primary" :disabled="sectionRename.saving" @click="saveSectionRename">保存</button>
        </div>
      </div>
    </div>

    <!-- 移动小节弹窗 -->
    <div v-if="sectionMove.show" class="modal-mask" @click.self="sectionMove.show = false">
      <div class="modal">
        <div class="modal-head">
          <h3>移动小节</h3>
          <button class="modal-close" @click="sectionMove.show = false"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
        </div>
        <div class="modal-body">
          <div class="field">
            <label>小节</label>
            <div class="move-doc"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-file-lines"/></svg>{{ sectionMove.origin?.title }}</div>
          </div>
          <div class="field">
            <label>当前章节</label>
            <input class="input" :value="sectionMove.chapter" disabled />
          </div>
          <div class="field">
            <label>移动到章节</label>
            <select v-model="sectionMove.toChapter" class="select">
              <option v-for="ch in chapters" :key="ch.name" :value="ch.name">{{ ch.title }}</option>
            </select>
          </div>
          <div class="field">
            <label>新文件名（可选，留空则保持原名）</label>
            <input v-model.trim="sectionMove.newName" class="input" placeholder="如：名词性从句（自动补 .md）" @keyup.enter="saveSectionMove" />
          </div>
        </div>
        <div class="modal-foot">
          <button class="btn btn-secondary" @click="sectionMove.show = false">取消</button>
          <button class="btn btn-primary" :disabled="sectionMove.saving" @click="saveSectionMove">移动</button>
        </div>
      </div>
    </div>

    <!-- 新建小节弹窗 -->
    <div v-if="sectionModal.show" class="modal-mask" @click.self="sectionModal.show = false">
      <div class="modal">
        <div class="modal-head">
          <h3>新建小节 · {{ siteName }}</h3>
          <button class="modal-close" @click="sectionModal.show = false"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
        </div>
        <div class="modal-body">
          <div class="field">
            <label>所属章节</label>
            <select v-model="sectionModal.chapter" class="select">
              <option v-for="ch in chapters" :key="ch.name" :value="ch.name">{{ ch.title }}</option>
            </select>
          </div>
          <div class="field">
            <label>小节文件名</label>
            <input v-model.trim="sectionModal.name" class="input" placeholder="如：名词性从句（自动补 .md）" @keyup.enter="saveNewSection" />
            <span class="hint">序号决定小节在章节内的排序</span>
          </div>
        </div>
        <div class="modal-foot">
          <button class="btn btn-secondary" @click="sectionModal.show = false">取消</button>
          <button class="btn btn-primary" :disabled="sectionModal.saving" @click="saveNewSection">创建并编辑</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { iconHref } from '@/lib/uiIcon';
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import http, { toast, confirmDialog, registerAdminLeave } from './api.js';
import { useSiteStore } from './stores/site.js';

// 站点列表与当前站点单一数据源统一取自 siteStore；
// site 是本视图对当前站点的镜像（供模板与 API 拼接），由 watch(currentSite) 与全局保持同步。
const siteStore = useSiteStore();
const site = ref(siteStore.currentSite);
const siteName = computed(() => siteStore.siteName);

const loading = ref(true);
const chapters = ref([]);
const openChapters = ref(new Set());

const currentFile = ref(null); // { chapter, file }
const draft = ref('');
const original = ref('');
const dirty = ref(false);
const saving = ref(false);
const lastSaved = ref('');
const mode = ref('split');

/* ---------- 预览 ---------- */
marked.setOptions({ breaks: true, gfm: true });
function sanitizeHtml(html) {
  return DOMPurify.sanitize(String(html || ''), {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed'],
  });
}
const previewHtml = computed(() => {
  try {
    return sanitizeHtml(marked.parse(draft.value || '*暂无内容*'));
  } catch (e) {
    return '<p style="color:#ef4444">Markdown 解析失败：' + e.message + '</p>';
  }
});

/* ---------- 加载 ---------- */
async function load() {
  loading.value = true;
  try {
    const data = await http(`/api/admin/knowledge/${site.value}`);
    chapters.value = data.chapters || [];
    // 默认展开第一个章节
    if (chapters.value.length && !openChapters.value.size) {
      openChapters.value.add(chapters.value[0].name);
    }
  } catch (e) { /* 401 全局处理 */ }
  loading.value = false;
}

async function switchSite(key) {
  if (site.value === key) return;
  if (dirty.value) {
    const ok = await confirmDialog({
      title: '切换站点',
      message: '当前小节尚未保存，切换站点将丢失修改，确定继续吗？',
      danger: false,
    });
    if (!ok) return;
  }
  siteStore.currentSite = key; // 统一入口，watch 负责后续清理与重载
}

// 全局站点切换联动：顶栏或其它入口修改 siteStore.currentSite 时本视图跟随
watch(() => siteStore.currentSite, (k) => {
  if (k === site.value) return;
  site.value = k;
  currentFile.value = null;
  openChapters.value = new Set();
  load();
});

function toggleChapter(name) {
  const s = new Set(openChapters.value);
  s.has(name) ? s.delete(name) : s.add(name);
  openChapters.value = s;
}

/* ---------- 编辑 ---------- */
async function openFile(chapter, file) {
  if (dirty.value) {
    const ok = await confirmDialog({
      title: '切换小节',
      message: '当前小节尚未保存，切换将丢失修改，确定继续吗？',
      danger: false,
    });
    if (!ok) return;
  }
  try {
    const data = await http(`/api/admin/knowledge/${site.value}/${encodeURIComponent(chapter)}/${encodeURIComponent(file)}`);
    currentFile.value = { chapter, file };
    draft.value = data.content;
    original.value = data.content;
    dirty.value = false;
    lastSaved.value = '';
  } catch (e) {
    toast(e.message, 'error');
  }
}

async function saveFile() {
  if (!currentFile.value) return;
  saving.value = true;
  try {
    await http(`/api/admin/knowledge/${site.value}/${encodeURIComponent(currentFile.value.chapter)}/${encodeURIComponent(currentFile.value.file)}`, {
      method: 'PUT',
      body: { content: draft.value },
    });
    original.value = draft.value;
    dirty.value = false;
    lastSaved.value = new Date().toLocaleTimeString('zh-CN', { hour12: false });
    toast('保存成功');
  } catch (e) {
    toast(e.message, 'error');
  }
  saving.value = false;
}

async function removeFile() {
  if (!currentFile.value) return;
  const { chapter, file } = currentFile.value;
  const ok = await confirmDialog({
    title: '删除小节',
    message: `确定删除「${file}」吗？该操作不可恢复。`,
    danger: true,
    requireText: file,
  });
  if (!ok) return;
  try {
    await http(`/api/admin/knowledge/${site.value}/${encodeURIComponent(chapter)}/${encodeURIComponent(file)}`, { method: 'DELETE' });
    toast('小节已删除');
    currentFile.value = null;
    load();
  } catch (e) {
    toast(e.message, 'error');
  }
}

/* ---------- 新建 ---------- */
const chapterModal = reactive({ show: false, mode: 'create', target: '', name: '', saving: false });
function openNewChapter() {
  chapterModal.mode = 'create';
  chapterModal.target = '';
  chapterModal.name = '';
  chapterModal.show = true;
}
function openChapterRename(ch) {
  chapterModal.mode = 'rename';
  chapterModal.target = ch.name;
  chapterModal.name = ch.title;
  chapterModal.show = true;
}
/**
 * 重命名 / 移动章节或小节会改变它们的存储标识（sectionId = 章节目录名/文件名）。
 * sectionId 是学员「完成度 / 笔记 / 经验 / 断点」的 key —— 后端会**自动迁移**这些 key，
 * 进度不会丢。仍要弹确认，是因为这是不可逆的结构变更（正文会跟着改名），
 * 且迁移失败时（极少）需要管理员知道。文案不再说"进度失效"。
 */
async function confirmProgressLoss(title, message) {
  return confirmDialog({ title, message, danger: true });
}

/**
 * 把后端返回的迁移结果如实告诉管理员（改了多少人的进度）。
 * 后端 ok() 会把 payload 展平，所以 r = { chapter, file, migrated, migrateFailed? }。
 */
function reportMigration(res) {
  if (!res) return;
  const m = res.migrated || {};
  if (res.migrateFailed || m.failed) {
    toast('文件已改好，但部分学员进度迁移失败，请检查服务端日志', 'error');
    return;
  }
  const users = m.users || 0;
  if (users > 0) toast(`已同步迁移 ${users} 位学员的进度`);
}

async function saveNewChapter() {
  if (!chapterModal.name) return toast('请输入章节名称', 'error');
  if (chapterModal.mode === 'rename' && chapterModal.name !== chapterModal.target) {
    const ok = await confirmProgressLoss(
      '重命名章节',
      `把章节「${chapterModal.target}」改名为「${chapterModal.name}」？`
        + '该章下所有小节的文件名会跟着变，学员进度会一并迁移（不会丢失）。此操作不可撤销。确定继续吗？',
    );
    if (!ok) return;
  }
  chapterModal.saving = true;
  try {
    if (chapterModal.mode === 'rename') {
      const r = await http(`/api/admin/knowledge/${site.value}/${encodeURIComponent(chapterModal.target)}`, {
        method: 'PUT',
        body: { newName: chapterModal.name },
      });
      toast('章节已重命名');
      reportMigration(r);
      if (currentFile.value && currentFile.value.chapter === chapterModal.target) closeCurrent();
    } else {
      await http(`/api/admin/knowledge/${site.value}`, { method: 'POST', body: { chapterName: chapterModal.name } });
      toast('章节已创建');
    }
    chapterModal.show = false;
    load();
  } catch (e) {
    toast(e.message, 'error');
  }
  chapterModal.saving = false;
}

async function removeChapter(ch) {
  if (dirty.value && currentFile.value && currentFile.value.chapter === ch.name) {
    const ok = await confirmDialog({
      title: '删除章节',
      message: '当前小节尚未保存，删除章节将丢失修改，确定继续吗？',
      danger: false,
    });
    if (!ok) return;
  }
  const ok = await confirmDialog({
    title: '删除章节',
    message: `确定删除章节「${ch.title}」吗？该章节下共 ${ch.sections.length} 个小节会被一并删除，不可恢复。\n请输入章节名「${ch.title}」确认：`,
    danger: true,
    requireText: ch.title,
  });
  if (!ok) return;
  try {
    await http(`/api/admin/knowledge/${site.value}/${encodeURIComponent(ch.name)}`, { method: 'DELETE' });
    toast('章节已删除');
    if (currentFile.value && currentFile.value.chapter === ch.name) closeCurrent();
    load();
  } catch (e) {
    toast(e.message, 'error');
  }
}

/* ---------- 小节重命名 / 移动 ---------- */
const sectionRename = reactive({ show: false, chapter: '', file: '', origin: null, name: '', saving: false });
function openSectionRename(ch, sec) {
  sectionRename.show = true;
  sectionRename.chapter = ch.name;
  sectionRename.file = sec.name;
  sectionRename.origin = sec;
  sectionRename.name = sec.title + '.md';
  sectionRename.saving = false;
}
async function saveSectionRename() {
  const newName = String(sectionRename.name || '').trim();
  if (!newName) return toast('请输入新文件名', 'error');
  const finalName = newName.endsWith('.md') ? newName : newName + '.md';
  if (finalName !== sectionRename.file) {
    const ok = await confirmProgressLoss(
      '重命名小节',
      `把「${sectionRename.file}」改名为「${finalName}」？学员在该小节的进度会一并迁移（不会丢失）。确定继续吗？`,
    );
    if (!ok) return;
  }
  sectionRename.saving = true;
  try {
    const r = await http(`/api/admin/knowledge/${site.value}/section/move`, {
      method: 'POST',
      body: { chapter: sectionRename.chapter, file: sectionRename.file, toChapter: sectionRename.chapter, newName },
    });
    toast('小节已重命名');
    reportMigration(r);
    sectionRename.show = false;
    closeIfCurrent(sectionRename.chapter, sectionRename.file);
    load();
  } catch (e) {
    toast(e.message, 'error');
  }
  sectionRename.saving = false;
}

const sectionMove = reactive({ show: false, chapter: '', file: '', origin: null, toChapter: '', newName: '', saving: false });
function openSectionMove(ch, sec) {
  sectionMove.show = true;
  sectionMove.chapter = ch.name;
  sectionMove.file = sec.name;
  sectionMove.origin = sec;
  sectionMove.toChapter = ch.name;
  sectionMove.newName = '';
  sectionMove.saving = false;
}
async function saveSectionMove() {
  if (!sectionMove.toChapter) return toast('请选择目标章节', 'error');
  const changedLocation = sectionMove.toChapter !== sectionMove.chapter || !!sectionMove.newName;
  if (changedLocation) {
    const ok = await confirmProgressLoss(
      '移动 / 改名小节',
      '移动或改名会改变小节的存储标识，学员在该小节的进度会一并迁移（不会丢失）。确定继续吗？',
    );
    if (!ok) return;
  }
  sectionMove.saving = true;
  try {
    const r = await http(`/api/admin/knowledge/${site.value}/section/move`, {
      method: 'POST',
      body: {
        chapter: sectionMove.chapter,
        file: sectionMove.file,
        toChapter: sectionMove.toChapter,
        newName: sectionMove.newName || undefined,
      },
    });
    toast('小节已移动');
    reportMigration(r);
    sectionMove.show = false;
    closeIfCurrent(sectionMove.chapter, sectionMove.file);
    load();
  } catch (e) {
    toast(e.message, 'error');
  }
  sectionMove.saving = false;
}

/** 关闭当前文件（若其指向被改名/移动/删除的小节） */
function closeIfCurrent(chapter, file) {
  if (currentFile.value && (chapter === undefined || currentFile.value.chapter === chapter) && currentFile.value.file === file) {
    closeCurrent();
  }
}
function closeCurrent() {
  currentFile.value = null;
  draft.value = '';
  original.value = '';
  dirty.value = false;
  lastSaved.value = '';
}

const sectionModal = reactive({ show: false, chapter: '', name: '', saving: false });
function openNewSection() {
  if (!chapters.value.length) return toast('请先创建章节', 'error');
  sectionModal.chapter = currentFile.value?.chapter || chapters.value[0].name;
  sectionModal.name = '';
  sectionModal.show = true;
}
async function saveNewSection() {
  if (!sectionModal.name) return toast('请输入小节文件名', 'error');
  sectionModal.saving = true;
  try {
    await http(`/api/admin/knowledge/${site.value}/${encodeURIComponent(sectionModal.chapter)}`, {
      method: 'POST',
      body: { fileName: sectionModal.name },
    });
    toast('小节已创建');
    sectionModal.show = false;
    await load();
    openChapters.value.add(sectionModal.chapter);
    openFile(sectionModal.chapter, sectionModal.name.replace(/\.md$/i, '') + '.md');
  } catch (e) {
    toast(e.message, 'error');
  }
  sectionModal.saving = false;
}

/* ---------- Ctrl+S 快捷保存 ---------- */
function onKeydown(e) {
  if ((e.ctrlKey || e.metaKey) && e.key === 's') {
    e.preventDefault();
    if (currentFile.value) saveFile();
  }
}
onMounted(() => window.addEventListener('keydown', onKeydown));
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown));

/* ---------- 离开守卫：导航/登出前提示未保存内容 ---------- */
const unregisterLeave = registerAdminLeave(() => {
  if (!dirty.value || !currentFile.value) return true;
  return window.confirm(`「${currentFile.value.file}」尚未保存，离开将丢失修改，确定继续吗？`);
});
onBeforeUnmount(unregisterLeave);

// 挂载即加载（与其它视图一致），否则进入页面会一直停留在骨架屏
load();
siteStore.loadSites();

defineExpose({ load });
</script>

<style scoped>
.content-view { display: flex; flex-direction: column; }

.site-switch {
  display: flex;
  gap: 3px;
  padding: 4px;
  background: var(--bg);
  border-radius: 10px;
}
.site-pill {
  padding: 7px 16px;
  border-radius: 7px;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--muted);
  transition: all 180ms;
}
.site-pill.active { background: #fff; color: var(--teal); box-shadow: 0 2px 8px rgba(21, 34, 56, 0.1); }

.content-layout {
  display: grid;
  grid-template-columns: 292px 1fr;
  gap: 16px;
  align-items: start;
}

/* ---- 章节树 ---- */
.chapter-panel { display: flex; flex-direction: column; max-height: calc(100vh - 210px); position: sticky; top: 0; }
.chapter-list { flex: 1; overflow-y: auto; padding: 10px; }

.chapter-item { margin-bottom: 2px; }
.chapter-head {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 3px 2px;
  border-radius: 9px;
  transition: background 130ms;
}
.chapter-head:hover { background: var(--bg); }
.chapter-main {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
  padding: 6px 8px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 700;
  color: var(--ink);
  text-align: left;
  transition: background 130ms;
}
.chapter-main:hover { background: var(--bg); }
.chapter-arrow { font-size: 10px; color: var(--muted); transition: transform 180ms; }
.chapter-item.open .chapter-arrow { transform: rotate(90deg); }
.chapter-folder { color: var(--orange); font-size: 12px; }
/* 章节名允许两行：292px 左栏里「翻译 · 起步：看懂中文，搭出骨架」这种名字
   单行只能显示一半，扫读时全靠悬停太费劲。 */
.chapter-name {
  flex: 1; min-width: 0;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  line-height: 1.35;
}
.chapter-count {
  font-size: 10.5px;
  font-weight: 800;
  color: var(--muted);
  background: var(--bg);
  padding: 1px 7px;
  border-radius: 99px;
}
.ch-act {
  width: 26px;
  height: 26px;
  display: grid;
  place-items: center;
  border-radius: 7px;
  font-size: 11px;
  color: var(--muted);
  opacity: 0;
  transition: all 120ms;
  flex: none;
}
.chapter-head:hover .ch-act,
.chapter-head .ch-act:focus-visible { opacity: 1; }
.ch-act:hover { color: var(--teal); background: var(--teal-light); }
.ch-act.danger:hover { color: var(--red); background: var(--red-light); }

.section-list {
  display: none;
  flex-direction: column;
  padding: 2px 0 6px 16px;
}
.chapter-item.open .section-list { display: flex; }
.section-row {
  display: flex;
  align-items: center;
  gap: 2px;
  border-radius: 8px;
  transition: background 120ms;
}
.section-row:hover { background: var(--teal-light); }
.section-item {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
  padding: 7px 10px;
  border-radius: 8px;
  font-size: 12.5px;
  color: var(--muted);
  text-align: left;
  transition: all 120ms;
}.section-item .ui-svg { font-size: 11px; opacity: 0.7; }
.section-row:hover .section-item { color: var(--teal); }
.section-row.active {
  color: var(--teal-dark);
  background: var(--teal-light);
  font-weight: 700;
}
.section-row.active .section-item { color: var(--teal-dark); }
.sec-act {
  border: 1px solid transparent;
  border-radius: 6px;
  color: var(--muted);
  width: 24px;
  height: 24px;
  flex: none;
  display: grid;
  place-items: center;
  font-size: 10.5px;
  opacity: 0;
  transition: all 120ms;
}
.section-row:hover .sec-act,
.section-row .sec-act:focus-visible { opacity: 1; }
.sec-act:hover { color: var(--teal); border-color: var(--border); }
.sec-act:disabled { opacity: 0; pointer-events: none; }
.section-name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.section-empty { font-size: 11.5px; color: var(--muted); padding: 4px 10px; margin: 0; }

.move-doc {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 9px 12px;
  background: var(--bg);
  border: 1px solid var(--border, #e5e9f0);
  border-radius: 8px;
  font-size: 13px;
  font-weight: 700;
  color: var(--text);
}.move-doc .ui-svg { color: var(--teal); font-size: 13px; }

/* ---- 编辑器 ---- */
.editor-panel { display: flex; flex-direction: column; min-height: calc(100vh - 210px); }
.editor-file { font-family: ui-monospace, 'Cascadia Code', Consolas, monospace; font-size: 13px; }

.mode-switch {
  display: flex;
  gap: 2px;
  padding: 3px;
  background: var(--bg);
  border-radius: 8px;
}
.mode-btn {
  padding: 5px 12px;
  border-radius: 6px;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--muted);
}
.mode-btn.active { background: #fff; color: var(--teal); box-shadow: 0 1px 5px rgba(21, 34, 56, 0.12); }

.editor-body {
  flex: 1;
  display: grid;
  min-height: 0;
}
.editor-body.mode-edit { grid-template-columns: 1fr; }
.editor-body.mode-split { grid-template-columns: 1fr 1fr; }
.editor-body.mode-preview { grid-template-columns: 1fr; }

.editor-textarea {
  width: 100%;
  min-height: 420px;
  padding: 18px 20px;
  border: none;
  border-right: 1px solid var(--line-soft);
  outline: none;
  resize: none;
  font-family: ui-monospace, 'Cascadia Code', Consolas, 'Courier New', monospace;
  font-size: 13px;
  line-height: 1.75;
  color: var(--ink);
  background: #fcfdfd;
}
.editor-body.mode-edit .editor-textarea { border-right: none; }

.editor-preview {
  padding: 18px 22px;
  overflow-y: auto;
  min-height: 420px;
  background: #fff;
}

.editor-foot {
  display: flex;
  gap: 18px;
  padding: 9px 20px;
  border-top: 1px solid var(--line-soft);
  font-size: 11.5px;
  color: var(--muted);
}.editor-foot .ui-svg { margin-right: 5px; font-size: 10px; }
.editor-foot span:last-child { margin-left: auto; color: var(--green); }

/* ---- 占位 ---- */
.editor-placeholder {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 80px 20px;
}
.placeholder-art {
  width: 72px;
  height: 72px;
  border-radius: 20px;
  display: grid;
  place-items: center;
  font-size: 28px;
  color: var(--teal);
  background: var(--teal-light);
  margin-bottom: 10px;
}
.editor-placeholder h3 { font-family: var(--font-serif); font-size: 18px; margin: 0; }
.editor-placeholder p { color: var(--muted); font-size: 13px; margin: 0; }

.btn-ghost.danger:hover { color: var(--red); background: var(--red-light); }

@media (max-width: 1000px) {
  .content-layout { grid-template-columns: 1fr; }
  .chapter-panel { position: static; max-height: 320px; }
  .editor-panel { min-height: 60vh; }
  .editor-body.mode-split { grid-template-columns: 1fr; }
}
</style>
