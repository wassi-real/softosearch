import { json } from '@sveltejs/kit';
import { OPENROUTER_API_KEY } from '$env/static/private';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => {
	if (!OPENROUTER_API_KEY) {
		return json(
			{ error: 'OpenRouter API key not configured', summary: '' },
			{ status: 500 }
		);
	}

	try {
		const { url: targetUrl, query } = await request.json();

		if (!targetUrl && !query) {
			return json(
				{ error: 'URL or query is required', summary: '' },
				{ status: 400 }
			);
		}

		let webContent = '';
		let finalUrl = targetUrl;

		// If query provided, search first and get top result
		if (query && !targetUrl) {
			const searchUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
			const searchResponse = await fetch(searchUrl, {
				headers: {
					'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
				}
			});

			if (searchResponse.ok) {
				const html = await searchResponse.text();
				const results = parseDuckDuckGoResults(html);
				if (results.length > 0) {
					finalUrl = results[0].url;
				}
			}
		}

		// Fetch web content from URL
		if (finalUrl) {
			try {
				const response = await fetch(finalUrl, {
					headers: {
						'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
						'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
						'Accept-Language': 'en-US,en;q=0.5'
					}
				});

				if (response.ok) {
					const html = await response.text();
					webContent = extractTextContent(html);
				}
			} catch (fetchError) {
				console.error('Error fetching URL:', fetchError);
			}
		}

		// Use AI to summarize the content
		const summary = await getAIBrowseSummary(finalUrl, query || '', webContent);

		return json({
			summary,
			url: finalUrl
		});
	} catch (error) {
		console.error('Browse error:', error);
		return json(
			{ error: 'Failed to browse and summarize', summary: '' },
			{ status: 500 }
		);
	}
};

function extractTextContent(html: string): string {
	// Remove script and style tags
	let text = html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '');
	text = text.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '');
	text = text.replace(/<noscript[^>]*>[\s\S]*?<\/noscript>/gi, '');
	
	// Extract text from common content tags
	const contentTags = ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'article', 'section', 'main', 'div'];
	let extractedText = '';
	
	for (const tag of contentTags) {
		const regex = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'gi');
		const matches = text.matchAll(regex);
		for (const match of matches) {
			const content = match[1].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
			if (content.length > 20) {
				extractedText += content + '\n\n';
			}
		}
	}
	
	// Fallback: extract all text
	if (extractedText.length < 200) {
		extractedText = text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
	}
	
	// Limit to 8000 characters to avoid token limits
	return extractedText.substring(0, 8000);
}

function parseDuckDuckGoResults(html: string): Array<{ url: string; title: string }> {
	const results: Array<{ url: string; title: string }> = [];
	const resultRegex = /<div[^>]*class="[^"]*result[^"]*"[^>]*>([\s\S]*?)<\/div>/gi;
	const resultMatches = html.matchAll(resultRegex);
	
	for (const match of resultMatches) {
		const resultHtml = match[1];
		const linkMatch = resultHtml.match(/<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/i);
		if (!linkMatch) continue;
		
		let url = linkMatch[1];
		const title = linkMatch[2].replace(/<[^>]*>/g, '').trim();
		
		if (url.startsWith('/l/?kh=') || url.includes('uddg=')) {
			const urlMatch = url.match(/uddg=([^&]+)/);
			if (urlMatch) {
				url = decodeURIComponent(urlMatch[1]);
			}
		}
		
		if (title && url && url.startsWith('http')) {
			results.push({ url, title });
			if (results.length >= 1) break; // Just need first result
		}
	}
	
	return results;
}

async function getAIBrowseSummary(url: string, query: string, content: string): Promise<string> {
	const userQuery = query || 'this webpage';
	
	const prompt = content 
		? `You are browsing the web for a user. They asked about: "${userQuery}"

Here is the content from the webpage at ${url}:

${content}

Please provide a comprehensive summary of this webpage. Include:
1. What the page is about
2. Key information, facts, or insights
3. Main topics covered
4. Any important details the user should know

Write a detailed, informative summary (3-5 paragraphs) that helps the user understand the content without needing to visit the page themselves.`
		: `A user asked you to browse and summarize: "${userQuery}"

The webpage at ${url} could not be accessed or parsed properly. Please provide a helpful response explaining that the content could not be retrieved, and suggest what the user might be looking for based on their query.`;

	try {
		const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
			method: 'POST',
			headers: {
				'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
				'Content-Type': 'application/json',
				'HTTP-Referer': 'https://github.com/your-repo',
				'X-Title': 'Search Engine'
			},
			body: JSON.stringify({
				model: 'openai/gpt-4o-mini',
				messages: [
					{
						role: 'user',
						content: prompt
					}
				],
				temperature: 0.7,
				max_tokens: 1000
			})
		});

		if (!response.ok) {
			const errorText = await response.text();
			console.error('OpenRouter API error:', errorText);
			throw new Error(`OpenRouter API error: ${response.status}`);
		}

		const data = await response.json();
		return data.choices?.[0]?.message?.content || 'Unable to generate summary.';
	} catch (error) {
		console.error('AI summarization error:', error);
		return content 
			? `Summary: This page contains information about ${userQuery}. ${content.substring(0, 500)}...`
			: `Unable to access or summarize the content from ${url}. Please try again or visit the page directly.`;
	}
}

