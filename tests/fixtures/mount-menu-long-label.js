import { flushSync, mount } from 'svelte';
import Fixture from './MenuLongLabelFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
