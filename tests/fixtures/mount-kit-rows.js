import { flushSync, mount } from 'svelte';
import Fixture from './KitRowsFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
