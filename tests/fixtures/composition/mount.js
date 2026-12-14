import { flushSync, mount } from 'svelte';
import Fixture from './DetailPageFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
