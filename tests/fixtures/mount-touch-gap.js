import { flushSync, mount } from 'svelte';
import TouchGapFixture from './TouchGapFixture.svelte';

globalThis.__fixture = { mount, flushSync, TouchGapFixture };
