import { flushSync, mount } from 'svelte';
import Dropzone from '../../src/lib/components/molecules/Dropzone.svelte';

globalThis.__fixture = { mount, flushSync, Dropzone };
