<script>
	import { ActionBar as Bar } from '@dorsk/tsumikit';
	const base = [{ id: 'share', label: 'Share' }];
	const actions = [...base, { id: 'radio', label: 'Radio' }, { id: 'share', label: 'Share link' }];
</script>

<Bar primary={{ id: 'play', label: 'Play' }} secondary={actions} />
