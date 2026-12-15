import { flushSync, mount } from 'svelte';
import Fixture from './SliderDirFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
