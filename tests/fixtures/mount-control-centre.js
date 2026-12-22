import { flushSync, mount } from 'svelte';
import Fixture from './ControlCentreFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
