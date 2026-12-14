import { flushSync, mount, unmount } from 'svelte';
import Fixture from './ResizablePanelTallFixture.svelte';

globalThis.__fixture = { mount, unmount, flushSync, Fixture };
