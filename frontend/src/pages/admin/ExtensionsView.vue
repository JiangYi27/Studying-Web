<template>
  <div class="ext-view">
    <div class="page-head">
      <div>
        <span class="eyebrow">Extension</span>
        <h1>拓展资料</h1>
        <p>上传与管理各站点的拓展文档（支持 .docx / .doc / .md）</p>
      </div>
      <div class="panel-tools">
        <div class="site-switch">
          <button
            v-for="s in siteStore.sites" :key="s.key"
            class="site-pill" :class="{ active: site === s.key }"
            @click="switchSite(s.key)"
          >{{ s.name }}</button>
        </div>
        <button class="btn btn-primary" @click="openCreate">
          <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-folder-plus"/></svg>新建分类
        </button>
        <input
          ref="fileInput" type="file" accept=".docx,.doc,.md" multiple hidden
          @change="onFilesPicked"
        />
      </div>
    </div>

    <!-- 上传进度 -->
    <div v-if="uploading" class="panel upload-panel">
      <div class="panel-body upload-body">
        <svg class="ui-svg upload-spin ui-spin" aria-hidden="true"><use href="/icons/nav-icons.svg#i-circle-notch"/></svg>
        <span>正在上传 {{ uploadName }}…</span>
      </div>
    </div>

    <!-- 分类展示 -->
    <div v-if="loading" class="panel"><div class="panel-body">
      <div v-for="i in 4" :key="i" class="skeleton" style="height: 56px; margin-bottom: 10px"></div>
    </div></div>

    <div v-else class="ext-groups">
      <div v-for="cat in categories" :key="cat.key" class="panel ext-group">
        <div class="panel-header">
          <div class="panel-title">
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-folder-open"/></svg>{{ cat.label }}
            <span class="tag tag-gray">{{ cat.docs.length }} 份文档</span>
          </div>
          <div class="panel-actions">
            <button class="btn btn-link" @click="openBatchRename(cat)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-object-ungroup"/></svg>批量重命名</button>
            <button class="btn btn-link" @click="openUpload(cat)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-cloud-arrow-up"/></svg>上传</button>
            <button class="btn btn-link" @click="openRename(cat)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-pen"/></svg>重命名</button>
            <button
              class="btn btn-link danger"
              :disabled="cat.docs.length > 0"
              :title="cat.docs.length ? '请先移动或删除其中的文档' : '删除该分类'"
              @click="openDelete(cat)"
            ><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-trash"/></svg>删除</button>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>文档名称</th>
                <th>简介</th>
                <th>类型</th>
                <th>推荐</th>
                <th style="text-align: right">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="!cat.docs.length">
                <td colspan="5" class="empty-row">
                  <div class="empty-state">
                    <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-file-circle-plus"/></svg>
                    <p>该分类暂无文档，点击右上角上传</p>
                  </div>
                </td>
              </tr>
              <tr v-for="doc in cat.docs" :key="doc.id">
                <td>
                  <div class="doc-cell">
                    <svg class="ui-svg doc-icon" aria-hidden="true"><use :href="iconHref(docIcon(doc.file))"/></svg>
                    <span class="doc-name">{{ doc.title }}</span>
                  </div>
                </td>
                <td class="doc-desc">{{ doc.description || '—' }}</td>
                <td><span class="tag tag-teal">{{ docExt(doc.file).toUpperCase() }}</span></td>
                <td>
                  <button
                    class="rec-toggle" :class="{ on: recommended.includes(doc.id) }"
                    :disabled="recSaving"
                    :title="recommended.includes(doc.id) ? '取消推荐：恢复按文件名排序' : '设为推荐：排到本分类最前面并显示角标'"
                    @click="toggleRecommend(doc)"
                  ><svg class="ui-svg" aria-hidden="true"><use :href="iconHref(recommended.includes(doc.id) ? 'star' : 'star')"/></svg>{{ recommended.includes(doc.id) ? '推荐' : '普通' }}</button>
                </td>
                <td style="text-align: right">
                  <div class="row-actions">
                    <button class="btn btn-link" @click="previewDoc(doc)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-eye"/></svg>预览</button>
                    <a class="btn btn-link" :href="downloadUrl(doc)" download><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-download"/></svg>下载</a>
                    <button v-if="docExt(doc.file) === 'md'" class="btn btn-link" @click="openDocEdit(doc)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-code"/></svg>编辑</button>
                    <button class="btn btn-link" @click="openDocRename(doc)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-pen-to-square"/></svg>重命名</button>
                    <button class="btn btn-link" @click="openMove(doc, cat)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-right-arrow-left"/></svg>移动</button>
                    <button class="btn btn-link danger" @click="removeDoc(doc, cat)"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-trash"/></svg>删除</button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- 新建分类弹窗 -->
    <div v-if="createModal.show" class="modal-mask" @click.self="createModal.show = false">
      <div class="modal">
        <div class="modal-head">
          <h3>新建分类 · {{ siteName }}</h3>
          <button class="modal-close" @click="createModal.show = false"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
        </div>
        <div class="modal-body">
          <div class="field">
            <label>分类名称</label>
            <input v-model.trim="createModal.label" class="input" placeholder="如：口语提升" @keyup.enter="saveCreate" />
            <span class="hint">将在当前站点下新增一个独立分类，对应服务器上的一个新文件夹，学员端会自动展示</span>
          </div>
        </div>
        <div class="modal-foot">
          <button class="btn btn-secondary" @click="createModal.show = false">取消</button>
          <button class="btn btn-primary" :disabled="createModal.saving" @click="saveCreate">创建</button>
        </div>
      </div>
    </div>

    <!-- 重命名分类弹窗 -->
    <div v-if="renameModal.show" class="modal-mask" @click.self="renameModal.show = false">
      <div class="modal">
        <div class="modal-head">
          <h3>重命名分类 · {{ siteName }}</h3>
          <button class="modal-close" @click="renameModal.show = false"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
        </div>
        <div class="modal-body">
          <div class="field">
            <label>分类名称</label>
            <input v-model.trim="renameModal.label" class="input" placeholder="请输入新的分类名称" @keyup.enter="saveRename" />
            <span class="hint">仅修改展示名称，文件夹路径与文件保持不变</span>
          </div>
        </div>
        <div class="modal-foot">
          <button class="btn btn-secondary" @click="renameModal.show = false">取消</button>
          <button class="btn btn-primary" :disabled="renameModal.saving" @click="saveRename">保存</button>
        </div>
      </div>
    </div>

    <!-- 移动文档弹窗 -->
    <div v-if="moveModal.show" class="modal-mask" @click.self="closeMove">
      <div class="modal">
        <div class="modal-head">
          <h3>移动文档</h3>
          <button class="modal-close" @click="closeMove"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
        </div>
        <div class="modal-body">
          <div class="field">
            <label>文档</label>
            <div class="move-doc">
              <svg class="ui-svg" aria-hidden="true"><use :href="iconHref(docIcon(moveModal.doc?.file || ''))"/></svg>{{ moveModal.doc?.title }}
            </div>
          </div>
          <div class="field">
            <label>当前分类</label>
            <input class="input" :value="moveModal.fromLabel" disabled />
          </div>
          <div class="field">
            <label>移动到</label>
            <select v-model="moveModal.to" class="select">
              <option v-for="c in moveTargets" :key="c.key" :value="c.key">{{ c.label }}</option>
            </select>
            <span v-if="!moveTargets.length" class="hint">当前站点下没有其他分类可移动</span>
          </div>
        </div>
        <div class="modal-foot">
          <button class="btn btn-secondary" @click="closeMove">取消</button>
          <button class="btn btn-primary" :disabled="moveModal.saving || !moveModal.to" @click="saveMove">
            <svg class="ui-svg ui-spin" v-if="moveModal.saving" aria-hidden="true"><use href="/icons/nav-icons.svg#i-circle-notch"/></svg>移动
          </button>
        </div>
      </div>
    </div>

    <!-- 批量重命名弹窗 -->
    <div v-if="batchRename.show" class="modal-mask" @click.self="batchRename.show = false">
      <div class="modal modal--editor">
        <div class="modal-head">
          <h3>批量重命名 · {{ batchRename.catLabel }}</h3>
          <button class="modal-close" @click="batchRename.show = false"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
        </div>
        <div class="modal-body batch-body">
          <div class="hint" style="margin-bottom: 10px">修改右侧文件名（含扩展名）后统一保存；未改动项自动跳过。</div>
          <div v-for="row in batchRename.rows" :key="row.original" class="batch-row">
            <span class="batch-orig">{{ row.friendly }}</span>
            <svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-arrow-right"/></svg>
            <input v-model.trim="row.value" class="input" :class="{ 'batch-err': row.error }" @input="row.error = ''" />
          </div>
          <div v-if="batchRename.error" class="form-err">{{ batchRename.error }}</div>
        </div>
        <div class="modal-foot">
          <button class="btn btn-secondary" @click="batchRename.show = false">取消</button>
          <button class="btn btn-primary" :disabled="batchRename.saving" @click="saveBatchRename">
            <svg class="ui-svg ui-spin" v-if="batchRename.saving" aria-hidden="true"><use href="/icons/nav-icons.svg#i-circle-notch"/></svg>{{ batchRename.saving ? '保存中…' : '保存全部' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 重命名文档弹窗 -->
    <div v-if="docRename.show" class="modal-mask" @click.self="docRename.show = false">
      <div class="modal">
        <div class="modal-head">
          <h3>重命名文档</h3>
          <button class="modal-close" @click="docRename.show = false"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
        </div>
        <div class="modal-body">
          <div class="field">
            <label>新文件名</label>
            <input v-model.trim="docRename.newName" class="input" placeholder="如：条件语句语法详解.md" @keyup.enter="saveDocRename" />
            <span class="hint">需保留扩展名（.docx / .doc / .md / .pdf）；改名后学员端标题同步更新</span>
          </div>
        </div>
        <div class="modal-foot">
          <button class="btn btn-secondary" @click="docRename.show = false">取消</button>
          <button class="btn btn-primary" :disabled="docRename.saving" @click="saveDocRename">
            <svg class="ui-svg ui-spin" v-if="docRename.saving" aria-hidden="true"><use href="/icons/nav-icons.svg#i-circle-notch"/></svg>保存
          </button>
        </div>
      </div>
    </div>

    <!-- 在线编辑内容弹窗（仅 Markdown） -->
    <div v-if="editModal.show" class="modal-mask preview-mask" @click.self="closeEdit">
      <div class="modal modal--editor">
        <div class="modal-head">
          <h3 style="display: flex; align-items: center; gap: 8px; flex: 1; overflow: hidden">
            <svg class="ui-svg" style="color: var(--teal)" aria-hidden="true"><use href="/icons/nav-icons.svg#i-file-lines"/></svg>
            <span class="ed-title">{{ editModal.title }}</span>
          </h3>
          <div class="ed-mode">
            <button class="btn btn-sm" :class="{ active: !editModal.preview }" @click="editModal.preview = false">编辑</button>
            <button class="btn btn-sm" :class="{ active: editModal.preview }" @click="editModal.preview = true">预览</button>
          </div>
          <button class="modal-close" @click="closeEdit"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
        </div>
        <div class="modal-body edit-body">
          <div v-if="editModal.loading" style="padding: 60px; text-align: center">
            <svg class="ui-svg ui-spin" style="font-size: 24px; color: var(--teal)" aria-hidden="true"><use href="/icons/nav-icons.svg#i-circle-notch"/></svg>
          </div>
          <template v-else>
            <textarea
              v-if="!editModal.preview"
              v-model="editModal.content"
              class="ed-ta"
              spellcheck="false"
              @keydown.ctrl.s.prevent="saveEdit"
              @keydown.meta.s.prevent="saveEdit"
            ></textarea>
            <div v-else class="doc-html md-body" v-html="editPreviewHtml"></div>
          </template>
        </div>
        <div class="modal-foot">
          <span class="hint" style="margin-right: auto">仅 Markdown 文档支持在线编辑 · Ctrl+S 快捷保存</span>
          <button class="btn btn-secondary" @click="closeEdit">取消</button>
          <button class="btn btn-primary" :disabled="editModal.saving || !editModal.loaded" @click="saveEdit">
            <svg class="ui-svg ui-spin" v-if="editModal.saving" aria-hidden="true"><use href="/icons/nav-icons.svg#i-circle-notch"/></svg>{{ editModal.saving ? '保存中…' : '保存' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 预览弹窗 -->
    <div v-if="previewModal.show" class="modal-mask preview-mask" @click.self="closePreview">
      <div class="modal modal--preview">
        <div class="modal-head">
          <h3><svg class="ui-svg" style="color: var(--teal); margin-right: 7px" aria-hidden="true"><use href="/icons/nav-icons.svg#i-file-lines"/></svg>{{ previewModal.title }}</h3>
          <button class="modal-close" @click="closePreview"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-xmark"/></svg></button>
        </div>
        <div class="modal-body preview-body">
          <div v-if="previewModal.loading" style="padding: 60px; text-align: center">
            <svg class="ui-svg ui-spin" style="font-size: 24px; color: var(--teal)" aria-hidden="true"><use href="/icons/nav-icons.svg#i-circle-notch"/></svg>
          </div>
          <div v-else class="doc-html md-body" v-html="previewModal.html"></div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { iconHref } from '@/lib/uiIcon';
import { ref, reactive, computed, watch } from 'vue';
import http, { toast, confirmDialog } from './api.js';
import { useSiteStore } from './stores/site.js';
import { marked } from 'marked';
import DOMPurify from 'dompurify';

// 站点列表与当前站点单一数据源统一取自 siteStore；
// site 是本视图对当前站点的镜像（供模板与 API 拼接），由 watch(currentSite) 与全局保持同步。
const siteStore = useSiteStore();
const site = ref(siteStore.currentSite);
const siteName = computed(() => siteStore.siteName);

// 全局站点切换联动：顶栏或其它入口修改 siteStore.currentSite 时本视图跟随重载
watch(() => siteStore.currentSite, (k) => {
  if (k === site.value) return;
  site.value = k;
  load();
});

const loading = ref(true);
const categories = ref([]);
// 「推荐」篇目 id（按站点隔离）；后台勾选后即时保存，学员端刷新即生效
const recommended = ref([]);
const recSaving = ref(false);
const fileInput = ref(null);
const uploading = ref(false);
const uploadName = ref('');
const uploadTarget = ref(''); // 当前上传的目标分类 key

let loadSeq = 0;
async function load() {
  const seq = ++loadSeq;
  loading.value = true;
  try {
    // 管理后台专用接口（走管理员鉴权），返回分类+文档列表；推荐名单并行取
    const [data, rec] = await Promise.all([
      http(`/api/admin/extension/list?site=${site.value}`),
      http(`/api/admin/extension/recommended?site=${site.value}`).catch(() => null),
    ]);
    if (seq !== loadSeq) return; // 竞态保护：快速切站时丢弃过期响应
    categories.value = data.categories || [];
    recommended.value = rec && Array.isArray(rec.ids) ? rec.ids.slice() : [];
  } catch (e) {
    if (e && e.status !== 401) toast(e.message || '加载文档列表失败', 'error');
  }
  if (seq === loadSeq) loading.value = false;
}

function switchSite(key) {
  if (siteStore.currentSite === key) return;
  siteStore.switchSite(key); // watch 负责重载
}

/* ---------- 推荐篇目：勾选即保存，只影响学员端排序与角标 ---------- */
async function toggleRecommend(doc) {
  if (recSaving.value) return;
  const was = recommended.value.includes(doc.id);
  const next = was
    ? recommended.value.filter((id) => id !== doc.id)
    : [...recommended.value, doc.id];
  recommended.value = next; // 乐观更新：点下去立刻看到状态，不等网络
  recSaving.value = true;
  try {
    const r = await http('/api/admin/extension/recommended', {
      method: 'PUT',
      body: { site: site.value, ids: next },
    });
    recommended.value = Array.isArray(r.ids) ? r.ids : next;
    toast(was ? '已取消推荐' : '已设为推荐');
  } catch (e) {
    // 失败回滚到点击前的状态
    recommended.value = was
      ? [...recommended.value, doc.id]
      : recommended.value.filter((id) => id !== doc.id);
    toast(e.message || '保存推荐失败', 'error');
  }
  recSaving.value = false;
}

/* ---------- 工具 ---------- */
function docExt(file) {
  const m = String(file).match(/\.(\w+)$/);
  return m ? m[1] : 'md';
}
function docIcon(file) {
  const ext = docExt(file);
  if (ext === 'md') return 'file-lines';
  return 'file-word';
}

/* ---------- 上传（指定目标分类） ---------- */
function openUpload(cat) {
  uploadTarget.value = cat.key;
  fileInput.value?.click();
}

async function onFilesPicked(e) {
  const files = [...e.target.files];
  e.target.value = '';
  if (!files.length) return;

  uploading.value = true;
  for (const f of files) {
    uploadName.value = f.name;
    const fd = new FormData();
    fd.append('file', f);
    try {
      // site/category 走查询参数：multer 在文件流开始时即需确定目录，
      // 此时 multipart body 里排在 file 之后的字段尚未解析完毕。
      // 上传不限时：大文件在弱网下远超默认 30s，且页面已有 uploading 状态可感知
      await http(`/api/admin/extension/upload?site=${site.value}&category=${encodeURIComponent(uploadTarget.value)}`, { method: 'POST', body: fd, timeout: 0 });
      toast(`「${f.name}」上传成功`);
    } catch (err) {
      toast(`「${f.name}」上传失败：${err.message}`, 'error');
    }
  }
  uploading.value = false;
  load();
}

/* ---------- 分类管理 ---------- */
const createModal = reactive({ show: false, label: '', saving: false });
function openCreate() {
  createModal.label = '';
  createModal.show = true;
}
async function saveCreate() {
  if (!createModal.label) return toast('请输入分类名称', 'error');
  createModal.saving = true;
  try {
    await http('/api/admin/extension/category', {
      method: 'POST',
      body: { site: site.value, label: createModal.label },
    });
    toast('分类已创建');
    createModal.show = false;
    load();
  } catch (e) {
    toast(e.message, 'error');
  }
  createModal.saving = false;
}

const renameModal = reactive({ show: false, key: '', label: '', saving: false });
function openRename(cat) {
  renameModal.key = cat.key;
  renameModal.label = cat.label;
  renameModal.show = true;
}
async function saveRename() {
  if (!renameModal.label) return toast('请输入分类名称', 'error');
  renameModal.saving = true;
  try {
    await http(`/api/admin/extension/category/${encodeURIComponent(renameModal.key)}`, {
      method: 'PUT',
      body: { site: site.value, label: renameModal.label },
    });
    toast('分类已重命名');
    renameModal.show = false;
    load();
  } catch (e) {
    toast(e.message, 'error');
  }
  renameModal.saving = false;
}

async function openDelete(cat) {
  if (cat.docs.length) return;
  const ok = await confirmDialog({
    title: '删除分类',
    message: `确定删除分类「${cat.label}」吗？删除后不可恢复。`,
    danger: true,
  });
  if (!ok) return;
  try {
    await http(`/api/admin/extension/category/${encodeURIComponent(cat.key)}?site=${site.value}`, { method: 'DELETE' });
    toast('分类已删除');
    load();
  } catch (e) {
    toast(e.message, 'error');
  }
}

/* ---------- 移动文档 ---------- */
const moveModal = reactive({ show: false, doc: null, fromKey: '', fromLabel: '', to: '', saving: false });
const moveTargets = computed(() => {
  if (!moveModal.fromKey) return [];
  return categories.value.filter((c) => c.key !== moveModal.fromKey);
});
function openMove(doc, cat) {
  moveModal.doc = doc;
  moveModal.fromKey = cat.key;
  moveModal.fromLabel = cat.label;
  moveModal.to = '';
  moveModal.show = true;
}
function closeMove() {
  if (moveModal.saving) return;
  moveModal.show = false;
  moveModal.doc = null;
}
async function saveMove() {
  if (!moveModal.to) return;
  moveModal.saving = true;
  try {
    await http('/api/admin/extension/move', {
      method: 'POST',
      body: {
        site: site.value,
        file: moveModal.doc.file,
        from: moveModal.fromKey,
        to: moveModal.to,
      },
    });
    toast('文档已移动');
    moveModal.show = false;
    load();
  } catch (e) {
    toast(e.message, 'error');
  }
  moveModal.saving = false;
}

/* ---------- 预览 / 下载 / 删除 ---------- */
const previewModal = reactive({ show: false, loading: false, title: '', html: '' });

async function previewDoc(doc) {
  previewModal.show = true;
  previewModal.loading = true;
  previewModal.title = doc.title;
  previewModal.html = '';
  try {
    const data = await http(`/api/admin/extension/preview/${encodeURIComponent(doc.id)}?site=${site.value}`);
    previewModal.html = data.html;
  } catch (e) {
    previewModal.html = '<p style="color:#ef4444">预览加载失败：' + e.message + '</p>';
  }
  previewModal.loading = false;
}
function closePreview() { previewModal.show = false; }

function downloadUrl(doc) {
  return `/api/admin/extension/download/${site.value}/${encodeURIComponent(doc.id)}`;
}

async function removeDoc(doc, cat) {
  const ok = await confirmDialog({
    title: '删除文档',
    message: `确定删除文档「${doc.title}」吗？学员将无法再访问该资料。为防止误删，请输入资料名称「${doc.title}」确认：`,
    danger: true,
    requireText: doc.title,
  });
  if (!ok) return;
  try {
    await http(`/api/admin/extension/${encodeURIComponent(doc.id)}?site=${site.value}`, { method: 'DELETE' });
    toast('文档已删除');
    cat.docs = cat.docs.filter(d => d.id !== doc.id);
  } catch (e) {
    toast(e.message, 'error');
  }
}

/* ---------- 批量重命名（单分类内） ---------- */
const batchRename = reactive({ show: false, catLabel: '', rows: [], error: '', saving: false });
function openBatchRename(cat) {
  batchRename.show = true;
  batchRename.catLabel = cat.label;
  batchRename.error = '';
  batchRename.saving = false;
  batchRename.rows = (cat.docs || []).map((d) => ({
    original: d.file,
    friendly: d.title,
    value: d.file,
    error: '',
  }));
  if (!batchRename.rows.length) toast('该分类暂无文档', 'error');
}
async function saveBatchRename() {
  // 前端不拦截扩展名，交给后端统一校验
  const changed = batchRename.rows.filter((r) => r.original !== r.value);
  if (!changed.length) {
    batchRename.error = '没有需要修改的文件';
    return;
  }
  const invalid = changed.filter((r) => !r.value);
  if (invalid.length) {
    batchRename.error = '新文件名不能为空';
    return;
  }
  batchRename.saving = true;
  batchRename.error = '';
  let failCount = 0;
  const done = [];
  for (const row of changed) {
    try {
      await http('/api/admin/extension/rename', {
        method: 'PUT',
        body: { site: site.value, from: row.original, newName: row.value },
      });
      done.push(row);
    } catch (e) {
      row.error = e.message;
      failCount++;
    }
  }
  batchRename.saving = false;
  if (failCount) batchRename.error = `${done.length} 项成功，${failCount} 项失败（红框项），请修正后重试。`;
  else toast(`已重命名 ${done.length} 份文档`);
  if (!failCount) {
    batchRename.show = false;
    load();
  }
}

/* ---------- 重命名文档 ---------- */
const docRename = reactive({ show: false, file: '', newName: '', saving: false });
function openDocRename(doc) {
  docRename.file = doc.file;
  docRename.newName = doc.file;
  docRename.saving = false;
  docRename.show = true;
}
async function saveDocRename() {
  if (!docRename.newName) return toast('请输入新文件名', 'error');
  docRename.saving = true;
  try {
    await http('/api/admin/extension/rename', {
      method: 'PUT',
      body: { site: site.value, from: docRename.file, newName: docRename.newName },
    });
    toast('文档已重命名');
    docRename.show = false;
    load();
  } catch (e) {
    toast(e.message, 'error');
  }
  docRename.saving = false;
}

/* ---------- 在线编辑内容（仅 Markdown） ---------- */
const editModal = reactive({ show: false, loading: false, saving: false, preview: false, file: '', title: '', content: '', original: '', loaded: false });
const editPreviewHtml = computed(() => {
  try {
    return DOMPurify.sanitize(marked.parse(editModal.content || '*暂无内容*'));
  } catch (e) {
    return '<p style="color:#ef4444">Markdown 解析失败：' + e.message + '</p>';
  }
});

async function openDocEdit(doc) {
  editModal.show = true;
  editModal.loading = true;
  editModal.preview = false;
  editModal.saving = false;
  editModal.loaded = false;
  editModal.file = doc.file;
  editModal.title = doc.title;
  editModal.content = '';
  editModal.original = '';
  try {
    const d = await http(`/api/admin/extension/content/${encodeURIComponent(doc.id)}?site=${site.value}`);
    if (d.type !== 'md') throw new Error('仅 Markdown 文档支持在线编辑');
    editModal.content = d.content || '';
    editModal.original = d.content || '';
    editModal.loaded = true;
  } catch (e) {
    // 加载失败必须关掉弹窗：否则 content 停留在空串，用户一保存就把原文覆盖成空文件
    toast(e.message, 'error');
    editModal.show = false;
  }
  editModal.loading = false;
}
async function closeEdit() {
  if (editModal.saving) return;
  if (editModal.content !== editModal.original) {
    const ok = await confirmDialog({
      title: '未保存的修改',
      message: '当前文档有未保存的修改，确定放弃吗？',
      danger: true,
    });
    if (!ok) return;
  }
  editModal.show = false;
}
async function saveEdit() {
  if (!editModal.loaded) return toast('文档尚未成功加载，已取消保存', 'error');
  editModal.saving = true;
  try {
    await http(`/api/admin/extension/content/${encodeURIComponent(editModal.file)}`, {
      method: 'PUT',
      body: { site: site.value, content: editModal.content },
    });
    toast('内容已保存');
    editModal.show = false;
    load();
  } catch (e) {
    toast(e.message, 'error');
  }
  editModal.saving = false;
}

load();
siteStore.loadSites();
defineExpose({ load });
</script>

<style scoped>
.ext-view { display: flex; flex-direction: column; gap: 16px; }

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

.upload-panel { border-color: var(--teal); }
.upload-body { display: flex; align-items: center; gap: 11px; padding: 14px 20px; font-size: 13px; color: var(--teal-dark); font-weight: 600; }
.upload-spin { font-size: 16px; }

.ext-groups { display: flex; flex-direction: column; gap: 16px; }

.doc-cell { display: flex; align-items: center; gap: 9px; }
.doc-icon { color: var(--teal); font-size: 14px; width: 16px; text-align: center; }
.doc-name { font-weight: 700; }
.doc-desc { color: var(--muted); font-size: 12.5px; max-width: 320px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* 一行 6 个操作按钮：12.5px 字号 + 4/6 内边距，六个并排会把「简介」列挤到只剩 200px。
   收到 12px / 3-4px，间距归零，靠 hover 底色区分。 */
.row-actions { display: inline-flex; gap: 0; }
.row-actions .btn-link { padding: 3px 4px; font-size: 12px; }.row-actions .btn-link .ui-svg { margin-right: 2px; }
.row-actions .danger { color: var(--red); }
.row-actions .danger:hover { background: var(--red-light); }

.rec-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border: 1px solid var(--border, #e5e9f0);
  border-radius: 999px;
  background: var(--bg);
  color: var(--muted);
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
  transition: all 160ms;
}.rec-toggle .ui-svg { font-size: 11px; }
.rec-toggle:hover { border-color: var(--teal); color: var(--teal); }
.rec-toggle.on { background: rgba(20, 184, 166, .12); border-color: var(--teal); color: var(--teal); }
.rec-toggle:disabled { opacity: .55; cursor: wait; }

.modal--preview { max-width: 760px; height: 82vh; }
.preview-body { padding: 0; }
.doc-html { padding: 22px 26px; }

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
}.move-doc .ui-svg { color: var(--teal); width: 15px; text-align: center; }

.batch-body { max-height: 56vh; overflow: auto; }
.batch-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 22px minmax(0, 1fr);
  align-items: center;
  gap: 10px;
  padding: 7px 0;
  border-bottom: 1px dashed var(--border);
}
.batch-row:last-child { border-bottom: 0; }
.batch-orig { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); font-size: 12.5px; }.batch-row > .ui-svg { color: var(--muted); font-size: 12px; text-align: center; }
.batch-row .input { height: 34px; padding: 0 10px; font-size: 12.5px; }
.input.batch-err { border-color: var(--red); background: rgba(239, 68, 68, 0.05); }
.form-err { margin-top: 10px; color: var(--red); font-size: 12px; }

.ed-title { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ed-mode {
  display: inline-flex;
  gap: 3px;
  margin-left: auto;
  margin-right: 12px;
  padding: 3px;
  background: var(--bg);
  border-radius: 8px;
}
.ed-mode .btn {
  padding: 5px 12px;
  font-size: 12px;
  font-weight: 700;
  color: var(--muted);
}
.ed-mode .btn.active { background: #fff; color: var(--teal); box-shadow: 0 2px 6px rgba(21, 34, 56, 0.1); }
.modal--editor { max-width: 820px; height: 84vh; }
.edit-body { padding: 0; display: flex; flex-direction: column; }
.ed-ta {
  flex: 1;
  min-height: 360px;
  width: 100%;
  padding: 18px 22px;
  border: 0;
  resize: none;
  outline: none;
  font-family: var(--font-mono);
  font-size: 13px;
  line-height: 1.75;
  color: var(--ink);
  background: #fbfaf7;
}

</style>
