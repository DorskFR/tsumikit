import { flushSync, mount } from 'svelte';
import Fixture from './GlyphStackWrapFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
