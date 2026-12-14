import { flushSync, mount } from 'svelte';
import Fixture from './ToggleLongLabelFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
