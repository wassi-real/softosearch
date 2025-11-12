import { json } from '@sveltejs/kit';
import { OPENROUTER_API_KEY } from '$env/static/private';
import type { RequestHandler } from './$types';

interface SearchResult {
	title: string;
	url: string;
	description: string;
}

interface AISummary {
	summary: string;
	urls: string[];
}

export const GET: RequestHandler = async ({ url }) => {
	const query = url.searchParams.get('q');

	if (!query) {
		return json({ summary: '', urls: [] });
	}

	if (!OPENROUTER_API_KEY) {
		return json(
			{ error: 'OpenRouter API key not configured', summary: '', urls: [] },
			{ status: 500 }
		);
	}

	try {
		// Step 1: Get DuckDuckGo search results
		const searchUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
		
		const searchResponse = await fetch(searchUrl, {
			headers: {
				'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
			}
		});

		if (!searchResponse.ok) {
			throw new Error('Failed to fetch search results');
		}

		const html = await searchResponse.text();
		const searchResults = parseDuckDuckGoResults(html);

		if (searchResults.length === 0) {
			return json({ summary: 'No results found for your search.', urls: [] });
		}

		// Step 2: Send results to AI for summarization and URL selection
		const aiSummary = await getAISummary(query, searchResults);

		return json({
			summary: aiSummary.summary,
			urls: aiSummary.urls
		});
	} catch (error) {
		console.error('Search error:', error);
		return json(
			{ error: 'Failed to process search', summary: '', urls: [] },
			{ status: 500 }
		);
	}
};

function parseDuckDuckGoResults(html: string): SearchResult[] {
	const results: SearchResult[] = [];
	
	// DuckDuckGo HTML structure uses result divs with links and snippets
	// Parse using regex since we're on the server side
	
	// Match result blocks - look for divs with class containing "result"
	const resultRegex = /<div[^>]*class="[^"]*result[^"]*"[^>]*>([\s\S]*?)<\/div>/gi;
	const resultMatches = html.matchAll(resultRegex);
	
	for (const match of resultMatches) {
		const resultHtml = match[1];
		
		try {
			// Extract title and URL from link
			const linkMatch = resultHtml.match(/<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/i);
			if (!linkMatch) continue;
			
			let url = linkMatch[1];
			const titleHtml = linkMatch[2];
			
			// Extract text from title (remove HTML tags)
			const title = titleHtml.replace(/<[^>]*>/g, '').trim();
			
			// Clean up URL - DuckDuckGo uses redirect URLs
			if (url.startsWith('/l/?kh=') || url.includes('uddg=')) {
				const urlMatch = url.match(/uddg=([^&]+)/);
				if (urlMatch) {
					url = decodeURIComponent(urlMatch[1]);
				}
			}
			
			// Extract description from snippet
			const snippetMatch = resultHtml.match(/<a[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>/i) ||
				resultHtml.match(/<span[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
			
			let description = '';
			if (snippetMatch) {
				description = snippetMatch[1].replace(/<[^>]*>/g, '').trim();
			}
			
			if (title && url) {
				results.push({
					title,
					url,
					description
				});
			}
		} catch (err) {
			// Skip malformed results
			continue;
		}
		
		if (results.length >= 10) break; // Limit to 10 results
	}
	
	// If regex parsing didn't work well, try alternative pattern
	if (results.length === 0) {
		// Try alternative: look for web-result divs
		const webResultRegex = /<div[^>]*class="[^"]*web-result[^"]*"[^>]*>([\s\S]*?)<\/div>/gi;
		const webMatches = html.matchAll(webResultRegex);
		
		for (const match of webMatches) {
			const resultHtml = match[1];
			
			try {
				// Look for any link with href
				const linkMatch = resultHtml.match(/<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/i);
				if (!linkMatch) continue;
				
				let url = linkMatch[1];
				const titleHtml = linkMatch[2];
				const title = titleHtml.replace(/<[^>]*>/g, '').trim();
				
				// Skip if it's not a proper URL
				if (!url.startsWith('http') && !url.startsWith('/l/')) continue;
				
				// Clean up URL
				if (url.startsWith('/l/?kh=') || url.includes('uddg=')) {
					const urlMatch = url.match(/uddg=([^&]+)/);
					if (urlMatch) {
						url = decodeURIComponent(urlMatch[1]);
					}
				}
				
				// Try to find description
				const descMatch = resultHtml.match(/<span[^>]*>([\s\S]{50,200})<\/span>/i);
				let description = '';
				if (descMatch) {
					description = descMatch[1].replace(/<[^>]*>/g, '').trim().substring(0, 200);
				}
				
				if (title && url) {
					results.push({
						title,
						url,
						description
					});
				}
			} catch (err) {
				continue;
			}
			
			if (results.length >= 10) break;
		}
	}
	
	return results;
}

async function getAISummary(query: string, results: SearchResult[]): Promise<AISummary> {
	// Format results for AI
	const resultsText = results.map((r, i) => 
		`${i + 1}. Title: ${r.title}\n   URL: ${r.url}\n   Description: ${r.description || 'No description available'}`
	).join('\n\n');

	const prompt = `You are a helpful search assistant. A user searched for: "${query}"

Here are the search results:
${resultsText}

Based on the user's search query, please:
1. Provide a brief, helpful summary (2-3 sentences) explaining what the user is looking for and what they'll find
2. Select ONLY the most relevant URL(s) that best match the user's search intent. Return 1-3 URLs maximum, separated by newlines.

Format your response as JSON with this structure:
{
  "summary": "Your summary here",
  "urls": ["url1", "url2", "url3"]
}

Only include URLs from the list above. Return valid JSON only.`;

	try {
		const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
			method: 'POST',
			headers: {
				'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
				'Content-Type': 'application/json',
				'HTTP-Referer': 'https://github.com/your-repo', // Optional
				'X-Title': 'Search Engine' // Optional
			},
			body: JSON.stringify({
				model: 'openai/gpt-4o-mini', // Using a cost-effective model
				messages: [
					{
						role: 'user',
						content: prompt
					}
				],
				temperature: 0.7,
				max_tokens: 500
			})
		});

		if (!response.ok) {
			const errorText = await response.text();
			console.error('OpenRouter API error:', errorText);
			throw new Error(`OpenRouter API error: ${response.status}`);
		}

		const data = await response.json();
		const aiResponse = data.choices?.[0]?.message?.content || '';

		// Parse JSON response from AI
		try {
			// Try to extract JSON from the response (in case AI adds extra text)
			const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);
			if (jsonMatch) {
				const parsed = JSON.parse(jsonMatch[0]);
				return {
					summary: parsed.summary || 'Summary not available',
					urls: Array.isArray(parsed.urls) ? parsed.urls.filter((url: string) => url && url.startsWith('http')) : []
				};
			}
		} catch (parseError) {
			console.error('Failed to parse AI response:', parseError);
		}

		// Fallback: extract URLs from text response
		const urlRegex = /https?:\/\/[^\s\)]+/g;
		const urls = aiResponse.match(urlRegex) || [];
		
		return {
			summary: aiResponse.split('\n')[0] || 'Summary not available',
			urls: urls.slice(0, 3) // Limit to 3 URLs
		};
	} catch (error) {
		console.error('AI summarization error:', error);
		// Fallback: return first result
		return {
			summary: `Based on your search for "${query}", here are the most relevant results.`,
			urls: results.slice(0, 3).map(r => r.url)
		};
	}
}
