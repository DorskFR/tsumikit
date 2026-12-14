<script lang="ts">
	import Dot from '../../src/lib/components/atoms/Dot.svelte';
	import GlyphStack from '../../src/lib/components/molecules/GlyphStack.svelte';
</script>

<div id="box" style="width: 120px">
	<GlyphStack stack="never">
		<Dot status="active" label="Running on worker zero two in the east region" />
		<Dot status="stale" label="Idle" />
	</GlyphStack>
</div>
<div id="one" style="width: 120px">
	<GlyphStack stack="never">
		<Dot status="active" label="Running on worker zero two in the east region" />
	</GlyphStack>
</div>
