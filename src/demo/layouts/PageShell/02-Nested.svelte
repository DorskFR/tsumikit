<script module>
	export const meta = {
		title: 'Nested Container renders flush',
		caption: 'a Container inside PageShell drops its gutter and max-width, so a section cannot add a second page inset.',
		layout: 'frame',
		height: '14rem'
	};
</script>

<script lang="ts">
	import { Container, PageShell, SectionHeader, Text } from '@dorsk/tsumikit';
</script>

<PageShell>
	<section>
		<SectionHeader title="Without Container" />
		<Text as="p">Starts on the shell gutter.</Text>
	</section>
	<Container gutter="2rem">
		<SectionHeader title="Inside a Container" />
		<Text as="p">Also starts on the shell gutter: the Container's 2rem gutter is ignored.</Text>
	</Container>
</PageShell>
