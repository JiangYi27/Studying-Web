<template>
  <div class="aq-view">
    <div class="aq-header">
      <h2 class="aq-title"><svg class="ui-svg" aria-hidden="true"><use href="/icons/nav-icons.svg#i-robot"/></svg> AI 答疑解惑</h2>
      <p class="aq-sub">选择合适的 AI 工具，让学习更高效</p>
    </div>

    <div class="aq-grid">
      <a
        v-for="tool in tools"
        :key="tool.key"
        :href="tool.url"
        target="_blank"
        rel="noopener noreferrer"
        class="aq-card"
      >
        <div class="aq-img-wrap">
          <img :src="tool.logo" :alt="tool.name" loading="lazy" @error="hideImg" />
        </div>
        <div class="aq-name">{{ tool.name }}</div>
        <div class="aq-desc">{{ tool.desc }}</div>
        <div class="aq-tags">
          <span v-for="t in tool.tags" :key="t" class="aq-tag">{{ t }}</span>
        </div>
      </a>
    </div>
  </div>
</template>

<script>
import './aiqa.css';
export default {
  name: 'AiqaView',
  setup() {
    const tools = [
      { key: 'deepseek', name: 'DeepSeek', desc: '深度思考，逻辑推理强', url: 'https://chat.deepseek.com/', logo: '/image/AI/deepseek.png', tags: ['推理', '编程'] },
      { key: 'tongyi', name: '通义千问', desc: '阿里大模型，多场景覆盖', url: 'https://qianwen.aliyun.com/', logo: '/image/AI/tongyiqianwen.png', tags: ['多模态', '办公'] },
      { key: 'doubao', name: '豆包', desc: '字节跳动，创意写作出色', url: 'https://www.doubao.com/', logo: '/image/AI/doubao.png', tags: ['写作', '创作'] },
      { key: 'kimi', name: 'Kimi', desc: '长文本处理，支持文件', url: 'https://kimi.moonshot.cn/', logo: '/image/AI/kimi.png', tags: ['长文本', '文件'] },
      { key: 'zhipu', name: '智谱清言', desc: '中英双语，科学知识丰富', url: 'https://www.zhipuai.cn/', logo: '/image/AI/zhipuqingyan.png', tags: ['双语', '知识库'] },
      { key: 'xunfei', name: '讯飞星火', desc: '语音交互，实时转写强', url: 'https://xinghuo.xfyun.cn/', logo: '/image/AI/xunfeixinghuo.png', tags: ['语音', '转写'] },
    ];

    function hideImg(e) {
      e.target.style.display = 'none';
    }

    return { tools, hideImg };
  },
};
</script>