import { flushSync, mount } from 'svelte';
import Fixture from './SmTouchFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
