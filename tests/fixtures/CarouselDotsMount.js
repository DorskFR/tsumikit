import { flushSync, mount } from 'svelte';
import Fixture from './CarouselDotsFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
