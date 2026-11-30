import { flushSync, mount } from 'svelte';
import Fixture from './InputClearGuardFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
