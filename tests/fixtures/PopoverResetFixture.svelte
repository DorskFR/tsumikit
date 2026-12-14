<script lang="ts">
	import Popover from '../../src/lib/components/molecules/Popover.svelte';
</script>

<div class="app">
	<div id="plain"><Popover label="Plain">{#snippet trigger()}P{/snippet}<p>Panel</p></Popover></div>
	<div class="row" id="row"><Popover label="Labels">{#snippet trigger()}L{/snippet}<p>Panel</p></Popover></div>
	<div class="row" id="classed">
		<Popover label="Classed" class="gone">{#snippet trigger()}C{/snippet}<p>Panel</p></Popover>
	</div>
	<div class="row" id="owned">
		<Popover label="Owned" triggerClass="mine">{#snippet trigger()}O{/snippet}<p>Panel</p></Popover>
	</div>
</div>
