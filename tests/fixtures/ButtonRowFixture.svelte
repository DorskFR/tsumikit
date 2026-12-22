<script lang="ts">
	import { Button, Icon, Popover } from '../../src/lib/index.js';

	const long = 'Honour the Retry-After header and cap the backoff at thirty seconds';
	const title = 'flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis';
</script>

<div style="width: 300px">
	<Button id="row" variant="ghost" block style="justify-content: flex-start; gap: 12px">
		<Icon name="user" /><span class="title" style={title}>{long}</span><span class="count">#128</span>
	</Button>
	<Button id="short" variant="ghost" block style="justify-content: flex-start; gap: 12px">
		<Icon name="user" /><span class="title" style={title}>Short</span><span class="count">#7</span>
	</Button>
	<Popover id="trigger" label="Labels" variant="ghost" size="sm" block style="justify-content: flex-start; gap: 12px">
		{#snippet trigger()}<span><Icon name="user" /></span><span class="title">Labels</span><span class="count" style="margin-inline-start: auto">2</span>{/snippet}
		panel
	</Popover>
	<Button id="single" block><Icon name="user" /> {long}</Button>
</div>
<Button id="inline"><span>Save</span><span>all</span></Button>
