import { flushSync, mount } from 'svelte';
import Fixture from './FilterChipsSlabFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
