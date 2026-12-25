import { flushSync, mount } from 'svelte';
import Fixture from './ProseGapsFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
