<script lang="ts">
	import RootLayout from '../../routes/+layout.svelte';
	import UserLayout from '../../routes/u/[username]/+layout.svelte';
</script>

<RootLayout>
	<UserLayout>
		<p>Page content</p>
	</UserLayout>
</RootLayout>
