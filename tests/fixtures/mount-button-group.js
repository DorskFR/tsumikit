import { flushSync, mount } from 'svelte';
import Fixture from './ButtonGroupFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
