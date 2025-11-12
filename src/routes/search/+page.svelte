<script lang="ts">
	import { page } from '$app/stores';
	import { onMount } from 'svelte';

	let summary = $state('');
	let urls = $state<string[]>([]);
	let loading = $state(true);
	let error = $state<string | null>(null);
	let searchQuery = $state('');
	let browsingUrl = $state<string | null>(null);
	let browseSummary = $state('');
	let browseLoading = $state(false);

	async function browseUrl(url: string) {
		browsingUrl = url;
		browseLoading = true;
		browseSummary = '';

		try {
			const response = await fetch('/api/browse', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({ url })
			});

			if (!response.ok) {
				throw new Error('Failed to browse URL');
			}

			const data = await response.json();
			browseSummary = data.summary || 'No summary available.';
		} catch (err) {
			browseSummary = err instanceof Error ? err.message : 'An error occurred while browsing.';
		} finally {
			browseLoading = false;
		}
	}

	function closeBrowse() {
		browsingUrl = null;
		browseSummary = '';
	}

	onMount(async () => {
		const query = $page.url.searchParams.get('q') || '';
		searchQuery = query;

		if (!query) {
			loading = false;
			return;
		}

		try {
			const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
			if (!response.ok) {
				throw new Error('Failed to fetch search results');
			}
			const data = await response.json();
			summary = data.summary || '';
			urls = data.urls || [];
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
			window.location.href = `/search?q=${encodeURIComponent(searchQuery.trim())}`;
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
						placeholder="Search the web..."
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
						<p class="loading-text">Searching and analyzing results...</p>
					</div>
				</div>
			{:else if error}
				<div class="results-message">
					<p class="results-message__title">Something went wrong</p>
					<p class="results-message__subtitle">{error}</p>
				</div>
			{:else if urls.length === 0}
				<div class="results-message">
					<p class="results-message__title">No results found</p>
					<p class="results-message__subtitle">Try a different search term</p>
				</div>
			{:else}
				<div class="results-container">
					{#if summary}
						<div class="summary-box">
							<p class="summary-text">{summary}</p>
						</div>
					{/if}
					<div class="urls-list">
						{#each urls as url, index}
							<div class="url-item-wrapper">
								<a
									href={url}
									target="_blank"
									rel="noopener noreferrer"
									class="url-link"
									style="animation-delay: {index * 100}ms;"
								>
									<span class="url-text">{url}</span>
									<svg class="url-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
										<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
										<polyline points="15 3 21 3 21 9"></polyline>
										<line x1="10" y1="14" x2="21" y2="3"></line>
									</svg>
								</a>
								<button
									type="button"
									onclick={() => browseUrl(url)}
									class="browse-button"
									title="Let AI browse this site for you"
								>
									<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
										<path d="M12 2L2 7l10 5 10-5-10-5z"></path>
										<path d="M2 17l10 5 10-5"></path>
										<path d="M2 12l10 5 10-5"></path>
									</svg>
									<span>AI Browse</span>
								</button>
							</div>
						{/each}
					</div>
					
					{#if browsingUrl}
						<div class="browse-modal">
							<div class="browse-modal-content">
								<div class="browse-modal-header">
									<h3>AI Browse Summary</h3>
									<button onclick={closeBrowse} class="close-button">×</button>
								</div>
								<div class="browse-modal-body">
									<p class="browse-url-display">{browsingUrl}</p>
									{#if browseLoading}
										<div class="browse-loading">
											<div class="loading-spinner"></div>
											<p>AI is browsing and analyzing the site...</p>
										</div>
									{:else if browseSummary}
										<div class="browse-summary">
											{browseSummary}
										</div>
									{/if}
								</div>
							</div>
						</div>
					{/if}
				</div>
			{/if}
		</div>
	</main>
</div>
