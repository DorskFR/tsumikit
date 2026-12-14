import { flushSync, mount } from 'svelte';
import Fixture from './ReducedMotionFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
