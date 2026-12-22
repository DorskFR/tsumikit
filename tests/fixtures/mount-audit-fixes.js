import { flushSync, mount } from 'svelte';
import Fixture from './AuditFixesFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
