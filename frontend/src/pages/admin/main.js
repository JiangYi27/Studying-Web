import { createApp } from 'vue';
import { createPinia } from 'pinia';
import AdminApp from './AdminApp.vue';
import './admin.css';

const pinia = createPinia();

createApp(AdminApp).use(pinia).mount('#app');
