<script lang="ts">
	import { page } from '$app/stores';
	import { onMount } from 'svelte';

	let summary = $state('');
	let loading = $state(true);
	let error = $state<string | null>(null);
	let searchQuery = $state('');

	onMount(async () => {
		const query = $page.url.searchParams.get('q') || '';
		searchQuery = query;

		if (!query) {
			loading = false;
			return;
		}

		try {
			const response = await fetch('/api/browse', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({ 
					query: query,
					url: query.startsWith('http') ? query : undefined
				})
			});

			if (!response.ok) {
				throw new Error('Failed to browse');
			}

			const data = await response.json();
			summary = data.summary || '';
			if (data.error) {
				error = data.error;
			}
		} catch (err) {
			error = err instanceof Error ? err.message : 'An error occurred';
		} finally {
			loading = false;
		}
	});

	function handleSearch() {
		if (searchQuery.trim()) {
			window.location.href = `/browse?q=${encodeURIComponent(searchQuery.trim())}`;
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Enter') {
			handleSearch();
		}
	}
</script>

<div class="search-page">
	<!-- Sticky Header with search bar -->
	<header class="search-header-sticky">
		<div class="search-header-content">
			<a href="/" class="search-logo">Search</a>
			<form onsubmit={(e) => { e.preventDefault(); handleSearch(); }} class="search-form-sticky">
				<div class="input-frame-sticky">
					<!-- svelte-ignore a11y_autofocus -->
					<input
						type="text"
						bind:value={searchQuery}
						onkeydown={handleKeydown}
						placeholder="Search for me... (URL or search term)"
						class="search-input-sticky"
						autofocus
					/>
				</div>
			</form>
		</div>
	</header>

	<!-- Results Container -->
	<main class="search-results-main">
		<div class="search-results-content">
			{#if loading}
				<div class="loading-state">
					<div class="loading-inner">
						<div class="loading-spinner"></div>
						<p class="loading-text">AI is browsing and analyzing...</p>
					</div>
				</div>
			{:else if error}
				<div class="results-message">
					<p class="results-message__title">Something went wrong</p>
					<p class="results-message__subtitle">{error}</p>
				</div>
			{:else if !summary}
				<div class="results-message">
					<p class="results-message__title">No summary available</p>
					<p class="results-message__subtitle">Try a different URL or search term</p>
				</div>
			{:else}
				<div class="browse-results-container">
					<div class="browse-summary-full">
						{summary}
					</div>
				</div>
			{/if}
		</div>
	</main>
</div>

