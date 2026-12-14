<script module>
	export const meta = {
		title: 'Boxes and trigger chrome',
		caption: 'box xs/sm/md/lg sizes the square; variant/tone/pill/control pass to the Popover trigger; placement picks the corner.',
		layout: 'stack'
	};
</script>

<script lang="ts">
	import { Cluster, Text, ThemePicker } from '@dorsk/tsumikit';
</script>

<Text size="xs" tone="muted">Boxes xs, sm, md, lg</Text>
<Cluster align="center" gap="var(--sp-10)">
	<ThemePicker box="xs" />
	<ThemePicker box="sm" />
	<ThemePicker box="md" />
	<ThemePicker box="lg" />
</Cluster>
<Text size="xs" tone="muted">Default, primary, pill, accent control, bottom-start</Text>
<Cluster align="center" gap="var(--sp-10)">
	<ThemePicker variant="default" />
	<ThemePicker variant="primary" />
	<ThemePicker variant="default" pill />
	<ThemePicker variant="default" tone="accent" control />
	<ThemePicker placement="bottom-start" />
</Cluster>
