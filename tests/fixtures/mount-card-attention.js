import { flushSync, mount } from 'svelte';
import Fixture from './CardAttentionFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
