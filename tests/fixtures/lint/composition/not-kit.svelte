<script>
	import { Button } from '@dorsk/tsumikit';
	import DetailHeader from './DetailHeader.svelte';
	import PageShell from './PageShell.svelte';
</script>

<PageShell>
	<DetailHeader title="Album" secondary={[{ id: 'a', label: 'a' }, { id: 'a', label: 'a' }]} />
	<div class="row"><Button>Share</Button><Button>Queue</Button></div>
	<section style="padding-inline: var(--sp-4); width: 30rem"></section>
</PageShell>
