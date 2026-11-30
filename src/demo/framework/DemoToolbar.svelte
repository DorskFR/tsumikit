<script lang="ts">
	import type { Snippet } from 'svelte';
	import {
		Badge,
		FontScalePicker,
		IconButton,
		Link,
		LookPicker,
		MotionSettings,
		ThemePicker,
		Toolbar
	} from '@dorsk/tsumikit';
	import { resolve } from '$app/paths';
	import pkg from '../../../package.json';

	let {
		extras
	}: {
		/** Global controls contributed by other features (sound settings, motion toggle). */
		extras?: Snippet;
	} = $props();
</script>

<Toolbar label="Showcase settings" density="compact" class="demo-toolbar">
	<Link href={resolve('shell')} class="cq-hide">AppShell</Link>
	<Link href={resolve('principles')} class="cq-hide">Principles</Link>
	{@render extras?.()}
	<MotionSettings size="sm" />
	<FontScalePicker box="sm" />
	<LookPicker size="sm" control label="Look" class="cq-hide" />
	<ThemePicker
		box="sm"
		auto
		autoLabel="Auto"
		autoHelp="Follows the system, with your last light and dark themes"
		placement="bottom-end"
	/>
	<IconButton
		href="https://github.com/DorskFR/tsumikit"
		icon="fork"
		label="Source on GitHub"
		box="sm"
	/>
	<Badge mono size="sm" class="cq-hide">v{pkg.version}</Badge>
</Toolbar>
