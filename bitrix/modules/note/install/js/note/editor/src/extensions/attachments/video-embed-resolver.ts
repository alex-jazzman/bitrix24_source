import { VideoService } from 'ui.video-service';
import { normalizeVideoUrl, isAllowedEmbedSrc } from './video-embed-parser';

// A video URL is one whitespace-free token without `]`, which is exactly what both markdown forms
// of the player can carry back: the bare-URL line matches `\S+` and the `[[video-embed url=...]]`
// token matches `[^\s\]]+`. Anything past that is a tail the provider matcher never consumed - the
// matchers are not anchored to the end of the URL, so the tail travels into the embed src as well.
const URL_BREAKING_CHARS = /[\s\]]/;

/**
 * Resolves a raw video URL to its embeddable form via ui.video-service.
 *
 * The single supplier of the `source` -> `src` pair: every entry point (markdown import, pasted
 * HTML, pasted link, insert command) resolves through here, so the host whitelist is applied once.
 *
 * The resolved src is re-checked host-wise: ui.video-service recognises a URL by a matcher that is
 * not always anchored to its start, so a crafted URL can carry a foreign prefix into the embed src.
 *
 * @return {{ source: string, src: string } | null} null when the input is not a single URL or its
 *   host is not a supported video provider - the caller then leaves the URL as a normal link.
 */
export function resolveVideoEmbed(rawUrl)
{
	const source = String(rawUrl).trim();
	if (source === '' || URL_BREAKING_CHARS.test(source))
	{
		return null;
	}

	const service = VideoService.createByUrl(normalizeVideoUrl(source));
	if (!service)
	{
		return null;
	}

	const src = service.getEmbeddedUrl();
	if (!isAllowedEmbedSrc(src))
	{
		return null;
	}

	return { source, src };
}
