<script module>
	export const meta = {
		title: 'Wrapping code blocks',
		caption: 'wrap breaks long code lines instead of scrolling them sideways, for narrow panels that must never scroll horizontally.',
		layout: 'grid'
	};
</script>

<script lang="ts">
	import { Prose, renderMarkdown, Text } from '@dorsk/tsumikit';

	const html = renderMarkdown('```\nkubectl -n workloads rollout restart deployment/api-gateway --context production-eu-west-1\n```');
</script>

<div style="max-width: 18rem">
	<Text size="xs" tone="muted">Default</Text>
	<Prose {html} />
</div>
<div style="max-width: 18rem">
	<Text size="xs" tone="muted">wrap</Text>
	<Prose {html} wrap />
</div>
