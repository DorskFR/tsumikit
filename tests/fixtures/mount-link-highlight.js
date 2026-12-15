import { flushSync, mount } from 'svelte';
import Fixture from './LinkHighlightFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
