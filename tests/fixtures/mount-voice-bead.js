import { flushSync, mount } from 'svelte';
import Fixture from './VoiceBeadFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
