import { flushSync, mount } from 'svelte';
import Fixture from './VoicePanelFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
