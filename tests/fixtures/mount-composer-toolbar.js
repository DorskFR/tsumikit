import { flushSync, mount } from 'svelte';
import Fixture from './ComposerToolbarFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
