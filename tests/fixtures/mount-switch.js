import { flushSync, mount } from 'svelte';
import Fixture from './SwitchFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
