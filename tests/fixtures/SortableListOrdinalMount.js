import { flushSync, mount } from 'svelte';
import Fixture from './SortableListOrdinalFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
