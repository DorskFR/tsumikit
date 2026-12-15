import { flushSync, mount } from 'svelte';
import Fixture from './SortableListCoverFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
