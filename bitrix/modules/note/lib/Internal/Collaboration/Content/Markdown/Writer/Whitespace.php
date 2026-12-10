<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Writer;

/**
 * Byte level scans for the whitespace of JS (the set of `JsCompat::WS`). They walk only the whitespace run at
 * an edge, so they stay linear where a regex with a trailing anchor would not.
 */
final class Whitespace
{
	private const THREE_BYTE = [
		"\u{1680}" => true, "\u{2000}" => true, "\u{2001}" => true, "\u{2002}" => true, "\u{2003}" => true,
		"\u{2004}" => true, "\u{2005}" => true, "\u{2006}" => true, "\u{2007}" => true, "\u{2008}" => true,
		"\u{2009}" => true, "\u{200A}" => true, "\u{2028}" => true, "\u{2029}" => true, "\u{202F}" => true,
		"\u{205F}" => true, "\u{3000}" => true, "\u{FEFF}" => true,
	];

	/**
	 * Bytes of the whitespace at the start of the text.
	 */
	public static function leading(string $text): int
	{
		$length = strlen($text);
		$pos = 0;
		while ($pos < $length)
		{
			$size = self::startingAt($text, $pos);
			if ($size === 0)
			{
				break;
			}
			$pos += $size;
		}

		return $pos;
	}

	/**
	 * Bytes of the whitespace at the end of the text.
	 */
	public static function trailing(string $text): int
	{
		$end = strlen($text);
		while ($end > 0)
		{
			$size = self::endingAt($text, $end);
			if ($size === 0)
			{
				break;
			}
			$end -= $size;
		}

		return strlen($text) - $end;
	}

	public static function isBlank(string $text): bool
	{
		return self::leading($text) === strlen($text);
	}

	private static function startingAt(string $text, int $pos): int
	{
		$byte = $text[$pos];
		if (self::isAscii($byte))
		{
			return 1;
		}
		if ($byte === "\xC2")
		{
			return ($text[$pos + 1] ?? '') === "\xA0" ? 2 : 0;
		}
		if ($byte >= "\xE1" && $byte <= "\xEF")
		{
			return isset(self::THREE_BYTE[substr($text, $pos, 3)]) ? 3 : 0;
		}

		return 0;
	}

	private static function endingAt(string $text, int $end): int
	{
		if (self::isAscii($text[$end - 1]))
		{
			return 1;
		}
		if ($end >= 2 && $text[$end - 1] === "\xA0" && $text[$end - 2] === "\xC2")
		{
			return 2;
		}

		return $end >= 3 && isset(self::THREE_BYTE[substr($text, $end - 3, 3)]) ? 3 : 0;
	}

	private static function isAscii(string $byte): bool
	{
		return $byte === ' ' || ($byte >= "\t" && $byte <= "\r");
	}
}
