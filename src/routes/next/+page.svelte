<script lang="ts">
	import { Link } from '@dorsk/tsumikit';
	import { resolve } from '$app/paths';

	$effect(() => {
		location.replace(`${resolve('')}${location.hash}`);
	});
</script>

<svelte:head>
	<meta name="robots" content="noindex" />
</svelte:head>

<p>The showcase moved to <Link href={resolve('')}>{resolve('')}</Link>.</p>
