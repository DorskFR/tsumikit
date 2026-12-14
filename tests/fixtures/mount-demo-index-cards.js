import { flushSync, mount } from 'svelte';
import Fixture from './DemoIndexCardsFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
