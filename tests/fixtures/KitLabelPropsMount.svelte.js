import { flushSync, mount } from 'svelte';
import { setLabels } from '../../src/lib/labels.svelte';
import Fixture from './KitLabelPropsFixture.svelte';

const locale = $state({ value: 'en' });

globalThis.__fixture = {
	mount,
	flushSync,
	Fixture,
	setLabels,
	setLocale: (/** @type {string} */ v) => (locale.value = v),
	getLocale: () => locale.value
};
