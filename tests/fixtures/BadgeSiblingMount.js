import { flushSync, mount } from 'svelte';
import Fixture from './BadgeSiblingFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
