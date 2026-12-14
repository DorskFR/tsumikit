import { flushSync, mount } from 'svelte';
import Fixture from './MetricWrapFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
