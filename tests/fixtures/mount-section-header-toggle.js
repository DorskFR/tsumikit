import { flushSync, mount } from 'svelte';
import Fixture from './SectionHeaderToggleFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
