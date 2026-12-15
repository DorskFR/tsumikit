<script lang="ts">
	import Badge from '../../src/lib/components/atoms/Badge.svelte';
	import Pagination from '../../src/lib/components/molecules/Pagination.svelte';
</script>

<Pagination page={2} pageCount={3} />
<Badge removable onremove={() => {}}>default</Badge>
<Badge removable onremove={() => {}} actionLabel="Drop tag">prop</Badge>
