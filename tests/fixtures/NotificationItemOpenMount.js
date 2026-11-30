import { flushSync, mount } from 'svelte';
import Fixture from './NotificationItemOpenFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
