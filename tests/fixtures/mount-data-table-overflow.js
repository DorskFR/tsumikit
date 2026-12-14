import { flushSync, mount, unmount } from 'svelte';
import Fixture from './DataTableOverflowFixture.svelte';

globalThis.__fixture = { mount, unmount, flushSync, Fixture };
