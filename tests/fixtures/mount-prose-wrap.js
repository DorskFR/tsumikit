import { flushSync, mount } from 'svelte';
import Fixture from './ProseWrapFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
