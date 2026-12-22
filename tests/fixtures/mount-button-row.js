import { flushSync, mount } from 'svelte';
import Fixture from './ButtonRowFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
