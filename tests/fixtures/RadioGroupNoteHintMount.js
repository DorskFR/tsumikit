import { flushSync, mount } from 'svelte';
import Fixture from './RadioGroupNoteHintFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
