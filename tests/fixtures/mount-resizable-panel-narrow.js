import { flushSync, mount, unmount } from 'svelte';
import Fixture from './ResizablePanelNarrowFixture.svelte';

globalThis.__fixture = { mount, unmount, flushSync, Fixture };
