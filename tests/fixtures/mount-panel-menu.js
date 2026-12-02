import { flushSync, mount } from 'svelte';
import Fixture from './PanelMenuFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
