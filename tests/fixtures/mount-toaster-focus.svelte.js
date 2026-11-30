import { flushSync, mount } from 'svelte';
import Toaster from '#lib/components/molecules/Toaster.svelte';
import { toasts } from '#lib/stores/toast.svelte.js';

globalThis.__fixture = { mount, flushSync, Toaster, toasts };
