<script lang="ts">
	let query = $state('');
	let searchMode = $state<'normal' | 'ai'>('normal');

	function handleSearch() {
		if (query.trim()) {
			if (searchMode === 'ai') {
				window.location.href = `/browse?q=${encodeURIComponent(query.trim())}`;
			} else {
				window.location.href = `/search?q=${encodeURIComponent(query.trim())}`;
			}
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Enter') {
			handleSearch();
		}
	}

	function toggleMode() {
		searchMode = searchMode === 'normal' ? 'ai' : 'normal';
	}
</script>

<div class="home">
	<div class="home-card animate-fade-in">
		<h1 class="search-heading">
			AI Search Engine
		</h1>
		<p class="search-subheading">
			Discover the web with AI-curated summaries and automated browsing tailored to your query.
		</p>

		<form onsubmit={(e) => { e.preventDefault(); handleSearch(); }} class="search-form">
			<div class="input-frame">
				<!-- svelte-ignore a11y_autofocus -->
				<input
					type="text"
					bind:value={query}
					onkeydown={handleKeydown}
					placeholder={searchMode === 'ai' ? 'Search for me... (URL or search term)' : 'Search the web...'}
					class="search-input"
					autofocus
				/>
				<button
					type="button"
					onclick={toggleMode}
					class="search-mode-toggle"
					title={searchMode === 'ai' ? 'Switch to normal search' : 'Switch to AI browse mode'}
				>
					{#if searchMode === 'ai'}
						<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<path d="M12 2L2 7l10 5 10-5-10-5z"></path>
							<path d="M2 17l10 5 10-5"></path>
							<path d="M2 12l10 5 10-5"></path>
						</svg>
						<span>AI Browse</span>
					{:else}
						<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<circle cx="11" cy="11" r="8"></circle>
							<path d="M21 21l-4.35-4.35"></path>
						</svg>
						<span>Normal</span>
					{/if}
				</button>
			</div>
		</form>
	</div>
</div>

<a
	href="https://mintmvp.com"
	target="_blank"
	rel="noopener noreferrer"
	class="mintmvp-badge"
>
	Made by MintMVP
</a>
