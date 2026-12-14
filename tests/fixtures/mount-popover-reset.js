import { flushSync, mount } from 'svelte';
import Fixture from './PopoverResetFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
