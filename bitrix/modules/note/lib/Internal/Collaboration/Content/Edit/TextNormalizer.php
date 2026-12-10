<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit;

/**
 * Normalization applied to both the document markdown and the text an edit looks for before matching:
 * trailing spaces, tabs and CRs of every line are dropped. Line endings of a request are unified before.
 */
final class TextNormalizer
{
	public static function normalize(string $text): NormalizedText
	{
		$normalized = '';
		$normalizedStarts = [];
		$sourceStarts = [];
		$sourceCursor = 0;
		$normalizedCursor = 0;
		$length = strlen($text);
		// line by line rather than a list of matches: an array for each line is many times the text
		for ($end = strpos($text, "\n"); ; $end = strpos($text, "\n", $end + 1))
		{
			$lineEnd = $end === false ? $length : $end;
			$offset = $lineEnd;
			while ($offset > $sourceCursor && strpos(" \t\r", $text[$offset - 1]) !== false)
			{
				$offset--;
			}
			if ($offset < $lineEnd)
			{
				if ($offset > $sourceCursor)
				{
					$normalizedStarts[] = $normalizedCursor;
					$sourceStarts[] = $sourceCursor;
					$normalized .= substr($text, $sourceCursor, $offset - $sourceCursor);
					$normalizedCursor = strlen($normalized);
				}
				$sourceCursor = $lineEnd;
			}
			if ($end === false)
			{
				break;
			}
		}

		if ($sourceCursor < $length)
		{
			$normalizedStarts[] = $normalizedCursor;
			$sourceStarts[] = $sourceCursor;
			$normalized .= substr($text, $sourceCursor);
		}

		return new NormalizedText($normalized, $normalizedStarts, $sourceStarts, $text);
	}

	/**
	 * Same as normalize() for the text an edit looks for, with two differences: the trailing line feeds are cut off,
	 * and the trailing spaces of the last line are kept unless a line feed follows them. The match does not have
	 * to end at the end of a line, and "foo " must not match "foobar".
	 */
	public static function normalizeFind(string $find): string
	{
		$trimmed = rtrim($find, "\r\n");
		if ($trimmed !== $find)
		{
			$text = self::normalize($trimmed)->text;
		}
		else
		{
			$feed = strrpos($find, "\n");
			$text
				= $feed === false
					? $find
					: self::normalize(substr($find, 0, $feed + 1))->text . substr($find, $feed + 1)
			;
		}

		return trim($text, " \t\r\n") === '' ? '' : $text;
	}

	/**
	 * CRLF and a lone CR become LF. That is all a replacement gets: its trailing spaces may be a hard line break.
	 */
	public static function unifyLineEndings(string $markdown): string
	{
		return str_replace(["\r\n", "\r"], "\n", $markdown);
	}
}
