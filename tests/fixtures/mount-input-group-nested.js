import { flushSync, mount } from 'svelte';
import Fixture from './InputGroupNestedFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
