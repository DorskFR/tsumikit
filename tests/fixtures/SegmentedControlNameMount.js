import { flushSync, mount } from 'svelte';
import Fixture from './SegmentedControlNameFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
