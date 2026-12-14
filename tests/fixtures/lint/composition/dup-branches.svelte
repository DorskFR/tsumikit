<script>
	import { DetailHeader } from '@dorsk/tsumikit';
	let { wide } = $props();
</script>

<DetailHeader title="Album" secondary={wide ? [{ id: 'shuffle', label: 'shuffle' }, { id: 'shuffle', label: 'shuffle' }] : [{ id: 'radio', label: 'radio' }]} />
