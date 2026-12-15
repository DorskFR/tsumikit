import { flushSync, mount } from 'svelte';
import Fixture from './ReadingSurfaceFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
