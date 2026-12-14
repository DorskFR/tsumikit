import { flushSync, mount } from 'svelte';
import Fixture from './DisclosureHeaderFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
