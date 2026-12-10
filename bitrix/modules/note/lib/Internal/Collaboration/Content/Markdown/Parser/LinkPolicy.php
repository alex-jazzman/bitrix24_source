<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser;

use Bitrix\Note\Internal\Collaboration\Content\Markdown\JsCompat;

/**
 * What the markdown parser lets into a link, an image source and a text colour: the same allow-lists
 * as the editor (`sanitizeUrl` of `utils/url.js`, `isSafeColor` of `formatting-extensions.js`).
 *
 * Unlike the editor, an accepted address is kept as written, the way the renderer wrote it: the editor
 * rewrites it through `new URL()` (a trailing slash, punycode, escaping), and the server has to give the
 * same document back for the same markdown. The addresses that `new URL()` turns into an address on another
 * host are the exception, they are written out the way the editor reads them: `//host` and `/\host` are
 * `https://host`, `http:host` is `http://host`. No such form reaches an `href` as it was typed.
 */
final class LinkPolicy
{
	private const ALLOWED_SCHEMES = ['http', 'https', 'blob'];

	private const INTERNAL_DOCUMENT = '~^(?:/note)?/document/([0-9]+)/?$~D';

	private const INTERNAL_WORKSPACE = '~^(?:/note)?/(?:workspace|collection)/([0-9]+)/?$~D';

	private const DATA_IMAGE = '~^data:image/(?:gif|jpeg|png|webp);base64,~i';

	/**
	 * @return string|null the address to store, null when the link has to be dropped
	 */
	public static function href(mixed $url): ?string
	{
		if (!is_string($url))
		{
			return null;
		}

		$trimmed = JsCompat::trim($url);
		if ($trimmed === '' || preg_match('/[\x00-\x20\x7F]/', $trimmed) === 1)
		{
			return null;
		}

		if ($trimmed[0] === '#')
		{
			return preg_match('/^#[a-z0-9-]+\z/', $trimmed) === 1 ? $trimmed : null;
		}

		$scheme = null;
		if (preg_match('/^([a-z][a-z0-9+.-]*):/i', $trimmed, $match) === 1)
		{
			$scheme = strtolower($match[1]);
			if (!in_array($scheme, self::ALLOWED_SCHEMES, true))
			{
				return null;
			}
			if ($scheme === 'blob')
			{
				return $trimmed;
			}

			$rest = substr($trimmed, strlen($scheme) + 1);
			if (preg_match('~^//[^/\\\\?#]~', $rest) === 1)
			{
				return $trimmed;
			}

			return self::onHost(ltrim($rest, '/\\'), $scheme);
		}

		if ($trimmed[0] === '/')
		{
			if (strlen($trimmed) > 1 && ($trimmed[1] === '/' || $trimmed[1] === '\\'))
			{
				return self::onHost(ltrim($trimmed, '/\\'), 'https');
			}

			return self::canonicalInternalPath($trimmed) ?? $trimmed;
		}

		return self::onHost(ltrim($trimmed, '\\'), 'https', false);
	}

	/**
	 * Whether the editor makes a link of the address at all: the scheme is allowed and a host, where there is one,
	 * is a host `new URL()` takes. The address is the one written, unescaped; an address without a scheme is
	 * read as `https://` and the address.
	 */
	public static function accepts(string $url): bool
	{
		$url = JsCompat::trim($url);
		if ($url === '')
		{
			return false;
		}
		if ($url[0] === '#')
		{
			return preg_match('/^#[a-z0-9-]+\z/', $url) === 1;
		}

		if (preg_match('/^([a-z][a-z0-9+.-]*):/i', $url, $match) === 1)
		{
			$scheme = strtolower($match[1]);
			if ($scheme === 'blob')
			{
				$rest = substr($url, strlen($match[0]));

				return !str_starts_with($rest, '//') || self::isHost(substr($rest, 2), true);
			}
			if ($scheme !== 'http' && $scheme !== 'https')
			{
				return false;
			}

			$rest = substr($url, strlen($match[0]));
			$slashes = strspn($rest, '/\\');

			// `https:a` and `https:/a` are relative to the page, `http:a` is not
			return ($scheme === 'https' && $slashes < 2) || self::isHost(substr($rest, $slashes));
		}

		if ($url[0] === '/' && ($url[1] ?? '') !== '/' && ($url[1] ?? '') !== '\\')
		{
			return true;
		}

		return self::isHost($url[0] === '/' ? substr($url, strspn($url, '/\\')) : $url);
	}

	/**
	 * The part of an address up to the path: user info, a host the browser takes and a port.
	 */
	private static function isHost(string $rest, bool $mayBeEmpty = false): bool
	{
		$authority = substr($rest, 0, strcspn($rest, '/\\?#'));
		if ($mayBeEmpty && $authority === '')
		{
			return true;
		}
		$at = strrpos($authority, '@');
		if ($at !== false)
		{
			$authority = substr($authority, $at + 1);
		}
		if (($authority[0] ?? '') === '[')
		{
			// what is in brackets is the browser's business, as long as they are closed
			return preg_match('/^\[[^\[\]]*\](?::[0-9]*)?\z/', $authority) === 1;
		}
		if (preg_match('/[\x80-\xFF]/', $authority) === 1)
		{
			// an international host is the browser's business
			return true;
		}

		$colon = strpos($authority, ':');
		$host = $colon === false ? $authority : substr($authority, 0, $colon);
		if ($colon !== false)
		{
			$port = ltrim(substr($authority, $colon + 1), '0');
			if (strspn($port, '0123456789') !== strlen($port) || strlen($port) > 5 || (int)$port > 65535)
			{
				return false;
			}
		}

		$host = preg_replace_callback(
			'/%([0-9A-Fa-f]{2})/',
			static fn(array $hex): string => chr((int)hexdec($hex[1])),
			$host,
		) ?? $host;
		if ($host === '' || preg_match('/[\x00-\x20\x7F#\/:<>?@\[\\\\\]^|%]/', $host) === 1)
		{
			return false;
		}

		return self::isIpv4OrName($host);
	}

	/**
	 * A host that ends with a number is an IPv4 address and has to be a valid one.
	 */
	private static function isIpv4OrName(string $host): bool
	{
		$parts = explode('.', $host);
		if (count($parts) > 1 && end($parts) === '')
		{
			array_pop($parts);
		}
		$last = (string)end($parts);
		if ($last === '' || (strspn($last, '0123456789') !== strlen($last) && self::ipv4Number($last) === null))
		{
			return true;
		}
		if (count($parts) > 4)
		{
			return false;
		}

		$numbers = [];
		foreach ($parts as $part)
		{
			$number = self::ipv4Number($part);
			if ($number === null)
			{
				return false;
			}
			$numbers[] = $number;
		}
		$last = array_pop($numbers);
		foreach ($numbers as $number)
		{
			if ($number > 255)
			{
				return false;
			}
		}

		return $last < 256 ** (5 - count($parts));
	}

	/**
	 * A part of an IPv4 address: decimal, octal with a leading zero, hexadecimal with `0x`.
	 */
	private static function ipv4Number(string $part): ?float
	{
		if ($part === '')
		{
			return null;
		}
		if (preg_match('/^0[xX]([0-9A-Fa-f]*)\z/', $part, $hex) === 1)
		{
			return $hex[1] === '' ? 0.0 : (float)hexdec($hex[1]);
		}
		if (strspn($part, '0123456789') !== strlen($part))
		{
			return null;
		}
		if (strlen($part) > 1 && $part[0] === '0')
		{
			return strspn($part, '01234567') === strlen($part) ? (float)octdec($part) : null;
		}

		return (float)$part;
	}

	/**
	 * The source of an inline image: a raster data URI or an address that passes {@see href()}. The source is
	 * kept as written, a relative path stays relative.
	 */
	public static function imageSource(mixed $url): ?string
	{
		if (!is_string($url))
		{
			return null;
		}

		$trimmed = JsCompat::trim($url);
		if (preg_match(self::DATA_IMAGE, $trimmed) === 1)
		{
			return $trimmed;
		}

		$href = self::href($trimmed);

		return $href !== null && self::readsAsHost($trimmed) ? $href : ($href === null ? null : $trimmed);
	}

	/**
	 * Whether the editor reads the address as one on another host although it is not written as `scheme://host`.
	 */
	private static function readsAsHost(string $url): bool
	{
		return preg_match('~^/[/\\\\]~', $url) === 1
			|| preg_match('~^https?:(?!//[^/\\\\?#])~i', $url) === 1;
	}

	/**
	 * An address of the form `host/path?query` on a scheme: the backslashes before the query are slashes, as the
	 * editor reads them, unless the address was written with no scheme at all and is kept as written; no host is
	 * no address.
	 */
	private static function onHost(string $rest, string $scheme, bool $slashes = true): ?string
	{
		if ($rest === '' || $rest[0] === '?' || $rest[0] === '#')
		{
			return null;
		}
		if (!$slashes)
		{
			return $scheme . '://' . $rest;
		}

		$cut = strcspn($rest, '?#');

		return $scheme . '://' . strtr(substr($rest, 0, $cut), '\\', '/') . substr($rest, $cut);
	}

	/**
	 * `isSafeColor`: hex, rgb(a), hsl(a) or a bare CSS colour name.
	 */
	public static function isSafeColor(mixed $value): bool
	{
		if (!is_string($value))
		{
			return false;
		}

		$color = JsCompat::trim($value);
		if ($color === '' || JsCompat::length($color) > 32)
		{
			return false;
		}

		if (preg_match('/^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})\z/i', $color) === 1)
		{
			return true;
		}

		$ws = JsCompat::WS;
		if (
			preg_match('/^rgba?\([' . $ws . '0-9.,%]*\)\z/iu', $color) === 1
			|| preg_match('/^hsla?\([' . $ws . '0-9.,%]*\)\z/iu', $color) === 1
		)
		{
			return true;
		}

		if (preg_match('/^[a-z]{3,20}\z/i', $color) === 1)
		{
			return !in_array(
				strtolower($color),
				['inherit', 'initial', 'unset', 'revert', 'currentcolor', 'transparent', 'none', 'auto'],
				true,
			);
		}

		return false;
	}

	/**
	 * A link to a neighbour document or workspace is stored as the canonical path the router uses.
	 */
	private static function canonicalInternalPath(string $url): ?string
	{
		$cut = strcspn($url, '?#');
		$path = substr($url, 0, $cut);
		$tail = substr($url, $cut);

		if (preg_match(self::INTERNAL_DOCUMENT, $path, $match) === 1)
		{
			return '/note/document/' . $match[1] . '/' . $tail;
		}
		if (preg_match(self::INTERNAL_WORKSPACE, $path, $match) === 1)
		{
			return '/note/workspace/' . $match[1] . '/' . $tail;
		}

		return null;
	}
}
