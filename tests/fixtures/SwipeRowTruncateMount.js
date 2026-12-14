import { flushSync, mount } from 'svelte';
import Fixture from './SwipeRowTruncateFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
