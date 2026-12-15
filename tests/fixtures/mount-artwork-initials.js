import { flushSync, mount } from 'svelte';
import Fixture from './ArtworkInitialsFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
