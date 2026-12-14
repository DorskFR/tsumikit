import { flushSync, mount } from 'svelte';
import Fixture from './StatusBarAlignFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
