<script setup>
import { onBeforeUnmount, watch } from 'vue';
import NoticeCard from './NoticeCard.vue';

const props = defineProps({
  visible: { type: Boolean, default: false },
  notice: { type: Object, default: null },
  index: { type: Number, default: 1 },
  total: { type: Number, default: 1 },
});
const emit = defineEmits(['close', 'go']);

function onKey(e) {
  if (e.key === 'Escape') emit('close');
}
watch(
  () => props.visible,
  (v) => {
    if (v) document.addEventListener('keydown', onKey);
    else document.removeEventListener('keydown', onKey);
  },
);
onBeforeUnmount(() => document.removeEventListener('keydown', onKey));
</script>

<template>
  <Teleport to="body">
    <Transition name="ntc">
      <div v-if="visible && notice" class="ntc-mask" @click.self="emit('close')">
        <NoticeCard
          :notice="notice"
          :index="index"
          :total="total"
          @close="emit('close')"
          @go="(to) => emit('go', to)"
        />
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.ntc-mask {
  position: fixed;
  inset: 0;
  z-index: 115000;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(16, 24, 40, 0.44);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
}

.ntc-enter-active { transition: opacity 0.2s ease; }
.ntc-leave-active { transition: opacity 0.15s ease; }
.ntc-enter-from, .ntc-leave-to { opacity: 0; }
.ntc-enter-active :deep(.ntc-card) { animation: ntcPop 0.26s cubic-bezier(0.34, 1.4, 0.64, 1) both; }
@keyframes ntcPop {
  from { opacity: 0; transform: scale(0.97) translateY(8px); }
  to { opacity: 1; transform: scale(1) translateY(0); }
}
</style>