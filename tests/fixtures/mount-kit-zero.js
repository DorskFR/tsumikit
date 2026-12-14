import { flushSync, mount } from 'svelte';
import Fixture from './KitZeroFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
