import { flushSync, mount } from 'svelte';
import Fixture from './TabsTouchFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
