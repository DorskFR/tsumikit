<script lang="ts">
	import Scrim from '../../src/lib/components/atoms/Scrim.svelte';
	import Spinner from '../../src/lib/components/atoms/Spinner.svelte';
	import CopyButton from '../../src/lib/components/molecules/CopyButton.svelte';
	import LoadMore from '../../src/lib/components/molecules/LoadMore.svelte';
</script>

<div id="copy"><CopyButton text="x" /></div>
<div id="copy-prop"><CopyButton text="x" label="Copier" /></div>
<div id="scrim"><Scrim onclose={() => {}} /></div>
<div id="loadmore"><LoadMore state="error" /></div>
<div id="spin-default"><Spinner variant="dots" /></div>
<div id="spin-undefined"><Spinner variant="dots" label={undefined} /></div>
<div id="spin-empty"><Spinner variant="dots" label="" /></div>
<div id="spin-decorative"><Spinner variant="dots" decorative /></div>
<div id="spin-decorative-label"><Spinner variant="dots" decorative label="Syncing" /></div>
<div id="spin-prop"><Spinner variant="dots" label="Syncing" /></div>
<div id="spin-icon-decorative"><Spinner decorative /></div>
