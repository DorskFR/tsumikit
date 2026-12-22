import { flushSync, mount, unmount } from 'svelte';
import Fixture from './IntrinsicWidthFixture.svelte';

globalThis.__fixture = { mount, unmount, flushSync, Fixture };
