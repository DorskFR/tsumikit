import { flushSync, mount } from 'svelte';
import Fixture from './ProseTableFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
