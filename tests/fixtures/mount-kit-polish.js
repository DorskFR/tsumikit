import { flushSync, mount } from 'svelte';
import Fixture from './KitPolishFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
