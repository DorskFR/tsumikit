import { flushSync, mount } from 'svelte';
import NavBar from '../../src/lib/components/layouts/NavBar.svelte';

globalThis.__fixture = { mount, flushSync, NavBar };
