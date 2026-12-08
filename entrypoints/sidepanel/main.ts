import { createApp } from 'vue';
import { createPinia } from 'pinia';
import '../../extension/ui/ac-tokens.css';
import './style.css';
import App from './App.vue';

createApp(App).use(createPinia()).mount('#app');
