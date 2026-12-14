<script lang="ts">
	import Button from '#lib/components/atoms/Button.svelte';
	import Checkbox from '#lib/components/atoms/Checkbox.svelte';
	import Gauge from '#lib/components/atoms/Gauge.svelte';
	import Input from '#lib/components/atoms/Input.svelte';
	import Link from '#lib/components/atoms/Link.svelte';
	import SegmentedProgress from '#lib/components/atoms/SegmentedProgress.svelte';
	import Swatch from '#lib/components/atoms/Swatch.svelte';
	import Switch from '#lib/components/atoms/Switch.svelte';
</script>

<Checkbox label="Tick" checked />
<Gauge value={40} label="Load" />
<Link href="#x">Read more</Link>
<SegmentedProgress segments={[{ value: 1, max: 2 }, { value: 0, max: 2 }]} label="Steps" />
<Switch label="On" checked />
<Swatch color="var(--accent)" label="Accent" interactive />
<Button loadingStyle="morph">Save</Button>
<Input aria-label="Name" />
