import { flushSync, mount } from 'svelte';
import Fixture from './ToggleGroupResetFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
