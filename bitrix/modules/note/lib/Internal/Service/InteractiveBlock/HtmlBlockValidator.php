<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\InteractiveBlock;

/**
 * Tells whether an HTML file built by the bot may become an interactive block of an article: an .html/.htm file
 * no larger than the viewer shows, loading nothing from outside. A link the reader follows is not a load: an
 * outgoing <a href> is allowed.
 *
 * No DOM on purpose: ext-dom is not required by the product. The markup, <style>, style="", <script> and
 * on* handlers are looked through with regular expressions, which is enough for a file the bot was asked to keep
 * self-contained; the sandbox of the viewer stays the actual barrier.
 */
class HtmlBlockValidator
{
	public const NOT_HTML = 'NOT_HTML';
	public const TOO_LARGE = 'TOO_LARGE';
	public const EXTERNAL_RESOURCE = 'EXTERNAL_RESOURCE';

	private const EXTENSIONS = ['html', 'htm'];

	/**
	 * An absolute or protocol-relative address. Browsers read a backslash as a slash in such addresses.
	 */
	private const EXTERNAL_URL = '(?:(?:https?|wss?|ftps?)\s*:\s*)?[\\\\/]{2}';

	private const QUOTE = '["\'`]';

	private const TAG_PATTERN = '~<([a-z][\w:-]*+)((?:"[^"]*+"|\'[^\']*+\'|[^\'">])*+)>~i';

	/**
	 * Documents nested in srcdoc deeper than this are refused unchecked.
	 */
	private const SRCDOC_MAX_DEPTH = 3;

	/**
	 * Attributes that load what they point to, by tag; '*' is any tag.
	 */
	private const LOADING_ATTRIBUTES = [
		'*' => ['src', 'srcset', 'poster', 'background', 'formaction'],
		'a' => ['ping'],
		'area' => ['ping'],
		'base' => ['href'],
		'link' => ['href', 'imagesrcset'],
		'image' => ['href', 'xlink:href'],
		'use' => ['href', 'xlink:href'],
		'feimage' => ['href', 'xlink:href'],
		'script' => ['href', 'xlink:href'],
		'object' => ['data'],
		'form' => ['action'],
		// SVG animation can set href of an element to an outside address.
		'set' => ['to'],
		'animate' => ['from', 'to', 'by', 'values'],
	];

	/**
	 * Attributes read as CSS: style="" and the SVG presentation attributes that take url() of an outside file.
	 */
	private const CSS_ATTRIBUTES = [
		'style', 'fill', 'stroke', 'filter', 'clip-path', 'mask', 'marker', 'marker-start', 'marker-mid',
		'marker-end', 'cursor',
	];

	/**
	 * Attributes holding a list of addresses, by the separator of the list.
	 */
	private const LIST_ATTRIBUTES = [
		'srcset' => ',',
		'imagesrcset' => ',',
		'values' => ';',
	];

	public function checkMeta(string $fileName, int $size, int $maxSize): ?string
	{
		$extension = mb_strtolower((string)pathinfo($fileName, PATHINFO_EXTENSION));
		if (!in_array($extension, self::EXTENSIONS, true))
		{
			return self::NOT_HTML;
		}

		if ($maxSize <= 0 || $size > $maxSize)
		{
			return self::TOO_LARGE;
		}

		return null;
	}

	public function checkContent(string $content, int $maxSize): ?string
	{
		if (strlen($content) > $maxSize)
		{
			return self::TOO_LARGE;
		}

		return $this->hasExternalResource($content) ? self::EXTERNAL_RESOURCE : null;
	}

	private function hasExternalResource(string $content, int $depth = 0): bool
	{
		if ($depth > self::SRCDOC_MAX_DEPTH)
		{
			return true;
		}

		$scripts = $this->extractBlocks($content, 'script');
		$styles = $this->extractBlocks($content, 'style');
		if ($scripts === null || $styles === null)
		{
			// A file the expressions cannot get through is refused rather than let in unchecked.
			return true;
		}

		foreach ($styles as $style)
		{
			if ($this->cssLoadsExternal($style))
			{
				return true;
			}
		}

		foreach ($scripts as $script)
		{
			// Inside <svg> the text of a script is not raw: character references in it are decoded.
			if ($this->scriptLoadsExternal($script) || $this->scriptLoadsExternal($this->decodeEntities($script)))
			{
				return true;
			}
		}

		$markup = $this->stripBlocks($content);
		$offset = 0;
		// One tag at a time: a file of thousands of small SVG elements must not be held as an array of tags.
		while (($found = preg_match(self::TAG_PATTERN, $markup, $match, PREG_OFFSET_CAPTURE, $offset)) === 1)
		{
			$offset = $match[0][1] + strlen($match[0][0]);

			if ($this->tagLoadsExternal(mb_strtolower($match[1][0]), $this->parseAttributes($match[2][0]), $depth))
			{
				return true;
			}
		}

		return $found !== 0;
	}

	/**
	 * @return string[]|null
	 */
	private function extractBlocks(string $content, string $tagName): ?array
	{
		$pattern = '~<' . $tagName . '\b(?:"[^"]*+"|\'[^\']*+\'|[^\'">])*+>(.*?)(?:</' . $tagName . '\s*>|$)~is';
		if (preg_match_all($pattern, $content, $matches) === false)
		{
			return null;
		}

		return $matches[1];
	}

	/**
	 * The markup with the bodies of <script> and <style> taken out, so that a "<" inside a script is not
	 * taken for a tag. The opening tags stay: their own attributes (src of a script) are checked as markup.
	 */
	private function stripBlocks(string $content): string
	{
		$stripped = preg_replace(
			'~(<(script|style)\b(?:"[^"]*+"|\'[^\']*+\'|[^\'">])*+>).*?(?:</\2\s*>|$)~is',
			'$1',
			$content,
		);

		return $stripped ?? '';
	}

	/**
	 * @return array<int, array{0: string, 1: string}>|null
	 */
	/**
	 * One attribute at a time, as the tags: a tag of a million attributes must not be held as an array of them.
	 * null is a failed match: the caller refuses the file.
	 *
	 * @return \Generator<int, array{0: string, 1: string}|null>
	 */
	private function parseAttributes(string $source): \Generator
	{
		$pattern = '~([^\s"\'>/=]++)(?:\s*=\s*(?:"([^"]*+)"|\'([^\']*+)\'|([^\s"\'>]++)))?~';
		$offset = 0;
		while (($found = preg_match($pattern, $source, $match, PREG_OFFSET_CAPTURE, $offset)) === 1)
		{
			$offset = $match[0][1] + strlen($match[0][0]);
			$value = ($match[2][0] ?? '') . ($match[3][0] ?? '') . ($match[4][0] ?? '');

			yield [
				mb_strtolower($match[1][0]),
				html_entity_decode($value, ENT_QUOTES | ENT_HTML5, 'UTF-8'),
			];
		}

		if ($found === false)
		{
			yield null;
		}
	}

	/**
	 * @param iterable<int, array{0: string, 1: string}|null> $attributes
	 */
	private function tagLoadsExternal(string $tagName, iterable $attributes, int $depth): bool
	{
		$loading = array_merge(self::LOADING_ATTRIBUTES['*'], self::LOADING_ATTRIBUTES[$tagName] ?? []);

		foreach ($attributes as $attribute)
		{
			if ($attribute === null)
			{
				return true;
			}

			[$name, $value] = $attribute;

			if (in_array($name, $loading, true) || isset(self::LIST_ATTRIBUTES[$name]))
			{
				if ($this->listLoadsExternal($value, self::LIST_ATTRIBUTES[$name] ?? null))
				{
					return true;
				}
			}

			if ($name === 'srcdoc' && $this->hasExternalResource($value, $depth + 1))
			{
				return true;
			}

			if (in_array($name, self::CSS_ATTRIBUTES, true) && $this->cssLoadsExternal($value))
			{
				return true;
			}

			if (str_starts_with($name, 'on') && $this->scriptLoadsExternal($value))
			{
				return true;
			}
		}

		return false;
	}

	private function listLoadsExternal(string $value, ?string $separator): bool
	{
		foreach ($separator === null ? [$value] : explode($separator, $value) as $candidate)
		{
			if ($this->isExternalUrl($candidate))
			{
				return true;
			}
		}

		return false;
	}

	private function isExternalUrl(string $value): bool
	{
		// Browsers drop tabs and line breaks anywhere in an address.
		$value = str_replace(["\t", "\n", "\r"], '', $value);

		return preg_match('~^\s*' . self::EXTERNAL_URL . '~i', $value) !== 0;
	}

	/**
	 * Looked through as written, with character references decoded (CSS inside <svg>), with CSS escapes decoded
	 * and without comments: each of them hides an address from a plain match. Comments are taken out in a copy,
	 * not instead: "/*" inside a string is not a comment, and dropping it would hide what follows.
	 */
	private function cssLoadsExternal(string $css): bool
	{
		if (strpbrk($css, '(@&') === false)
		{
			return false;
		}

		$url = '\s*["\']?\s*' . self::EXTERNAL_URL;
		$patterns = [
			'~\b(?:url|src)\s*\(' . $url . '~i',
			// image-set() takes bare strings besides url(); a ";" of a data URL or a ")" of a quoted address in
			// url() must not end the look.
			'~image-set\s*\((?:(?>"[^"]*+"|\'[^\']*+\'|url\s*\((?:"[^"]*+"|\'[^\']*+\'|[^)"\'])*+\)|[^;{}"\']))*?'
				. '["\']\s*' . self::EXTERNAL_URL . '~i',
			'~@import\s*(?:url\s*\()?' . $url . '~i',
		];

		$decoded = $this->decodeCssEscapes($this->decodeEntities($css));
		if ($decoded === null)
		{
			return true;
		}

		$variants = [$css, $decoded, preg_replace('~/\*.*?(?:\*/|$)~s', '', $decoded)];
		foreach ($variants as $variant)
		{
			// null is a failed replacement: refused, never let through.
			if ($variant === null || ($variant !== '' && $this->matchesAny($patterns, $variant)))
			{
				return true;
			}
		}

		return false;
	}

	private function decodeEntities(string $text): string
	{
		return str_contains($text, '&') ? html_entity_decode($text, ENT_QUOTES | ENT_HTML5, 'UTF-8') : $text;
	}

	private function decodeCssEscapes(string $css): ?string
	{
		if (!str_contains($css, '\\'))
		{
			return $css;
		}

		return preg_replace_callback(
			'~\\\\(?:([0-9a-f]{1,6})[ \t\r\n\f]?|(\r\n|[\r\n\f])|(.))~is',
			static function (array $match): string {
				if (($match[1] ?? '') !== '')
				{
					$char = mb_chr((int)hexdec($match[1]), 'UTF-8');

					return $char === false || $char === "\0" ? "\u{FFFD}" : $char;
				}

				// An escaped line break is no character at all.
				return ($match[2] ?? '') !== '' ? '' : $match[3];
			},
			$css,
		);
	}

	private function scriptLoadsExternal(string $script): bool
	{
		$url = '\s*' . self::QUOTE . '\s*' . self::EXTERNAL_URL;
		$patterns = [
			'~\bfetch\s*\(' . $url . '~i',
			// XMLHttpRequest takes its address in open(method, url).
			'~\.open\s*\(\s*' . self::QUOTE . '\w*+' . self::QUOTE . '\s*,' . $url . '~i',
			'~\bimport\s*\(' . $url . '~i',
			'~\bimport\b[^;\'"`]*?(?:\bfrom\s*)?' . self::QUOTE . '\s*' . self::EXTERNAL_URL . '~i',
			'~\bnew\s+(?:WebSocket|EventSource|Worker|SharedWorker)\s*\(' . $url . '~i',
			'~\bsendBeacon\s*\(' . $url . '~i',
			'~\bimportScripts\s*\(' . $url . '~i',
		];

		return $this->matchesAny($patterns, $script) || $this->cssLoadsExternal($script);
	}

	/**
	 * @param string[] $patterns
	 */
	private function matchesAny(array $patterns, string $subject): bool
	{
		foreach ($patterns as $pattern)
		{
			// false is a failed match: refused, never let through.
			if (preg_match($pattern, $subject) !== 0)
			{
				return true;
			}
		}

		return false;
	}
}
