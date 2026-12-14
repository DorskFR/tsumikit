<script module>
	export const meta = {
		title: 'Sizes',
		caption: 'size="sm" and "md" set the trigger box and the panel density; variant and tone pass to the trigger.',
	};
</script>

<script lang="ts">
	import { Cluster, SoundSettings } from '@dorsk/tsumikit';
</script>

<Cluster align="center" gap="var(--sp-10)">
	<SoundSettings size="sm" />
	<SoundSettings size="md" />
	<SoundSettings size="md" variant="primary" label="Audio" />
</Cluster>
