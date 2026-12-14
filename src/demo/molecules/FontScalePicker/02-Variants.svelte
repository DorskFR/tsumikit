<script module>
	export const meta = {
		title: 'Boxes and trigger chrome',
		caption: 'box xs/sm/md/lg; variant/tone/pill/control pass to the Popover trigger; placement picks the corner.',
		layout: 'stack'
	};
</script>

<script lang="ts">
	import { Cluster, FontScalePicker, Text } from '@dorsk/tsumikit';
</script>

<Text size="xs" tone="muted">Boxes xs, sm, md, lg</Text>
<Cluster align="center" gap="var(--sp-10)">
	<FontScalePicker box="xs" />
	<FontScalePicker box="sm" />
	<FontScalePicker box="md" />
	<FontScalePicker box="lg" />
</Cluster>
<Text size="xs" tone="muted">Default, primary, pill, info control, bottom-start</Text>
<Cluster align="center" gap="var(--sp-10)">
	<FontScalePicker variant="default" />
	<FontScalePicker variant="primary" />
	<FontScalePicker variant="default" pill />
	<FontScalePicker variant="default" tone="info" control />
	<FontScalePicker placement="bottom-start" />
</Cluster>
