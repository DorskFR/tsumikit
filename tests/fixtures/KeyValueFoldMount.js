import { flushSync, mount } from 'svelte';
import Fixture from './KeyValueFoldFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
