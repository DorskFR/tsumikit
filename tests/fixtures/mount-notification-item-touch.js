import { flushSync, mount } from 'svelte';
import Fixture from './NotificationItemTouchFixture.svelte';

globalThis.__fixture = { mount, flushSync, Fixture };
