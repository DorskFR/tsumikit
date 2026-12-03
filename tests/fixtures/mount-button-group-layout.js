import { flushSync, mount } from 'svelte';
import Fixture from './ButtonGroupLayoutFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
