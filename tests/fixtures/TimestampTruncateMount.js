import { flushSync, mount } from 'svelte';
import Fixture from './TimestampTruncateFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
