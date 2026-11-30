import { flushSync, mount } from 'svelte';
import Fixture from './CardNestedFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
