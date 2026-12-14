<script lang="ts">
	import Container from '../../../src/lib/components/layouts/Container.svelte';
	import PageShell from '../../../src/lib/components/layouts/PageShell.svelte';
</script>

<Container data-probe="outer" gutter="2rem" size="40rem"><p>outside</p></Container>
<PageShell>
	<Container data-probe="inner" gutter="2rem" size="40rem"><p>inside</p></Container>
	<PageShell data-probe="shell"><p>nested shell</p></PageShell>
</PageShell>
