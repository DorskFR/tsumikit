import { flushSync } from 'svelte';
import { toasts } from '#lib/stores/toast.svelte.js';

globalThis.__fixture = { flushSync, toasts };
