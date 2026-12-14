<script lang="ts">
	import { DetailHeader } from '@dorsk/tsumikit';
</script>

{#snippet header(album: { title: string })}
	{@const acts = [{ id: 'queue', label: 'Queue' }, { id: 'radio', label: 'Radio' }]}
	<DetailHeader title={album.title} primary={{ id: 'play', label: 'Play' }} secondary={acts} />
{/snippet}
