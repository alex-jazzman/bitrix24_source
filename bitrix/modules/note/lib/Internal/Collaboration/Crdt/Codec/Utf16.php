<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Codec;

/**
 * Strings of the format are UTF-8 but their lengths and offsets are counted in UTF-16 code units.
 * Every method expects a valid UTF-8 string.
 */
final class Utf16
{
	private const REPLACEMENT = "\u{FFFD}";

	public static function length(string $text): int
	{
		if (preg_match('/[\x80-\xFF]/', $text) !== 1)
		{
			return strlen($text);
		}

		// every four-byte sequence is a surrogate pair, one extra unit on top of its character
		return mb_strlen($text, 'UTF-8') + (int)preg_match_all('/[\xF0-\xF7]/', $text);
	}

	/**
	 * Cuts the text after $offset units. A cut between the two halves of a surrogate pair turns each half into
	 * U+FFFD (one unit each), so every peer that has to cut a pair ends up with the same text.
	 *
	 * @param int $units length of the text in units, as {@see length()} returns it
	 * @return array{0: string, 1: string}
	 */
	public static function split(string $text, int $units, int $offset): array
	{
		[$position, $inPair] = self::cut($text, 0, strlen($text), $units, $offset);

		return $inPair
			? [substr($text, 0, $position) . self::REPLACEMENT, self::REPLACEMENT . substr($text, $position + 4)]
			: [substr($text, 0, $position), substr($text, $position)];
	}

	/**
	 * Where the part of the text that starts at the byte $from and is $bytes long is cut after $offset units. The
	 * part is walked from the end nearer to the cut, so cuts of one long text one after another stay cheap.
	 *
	 * @param int $units length of the part in units
	 * @return array{0: int, 1: bool} the byte of the cut, and whether it falls inside the four bytes that start there
	 */
	public static function cut(string $text, int $from, int $bytes, int $units, int $offset): array
	{
		if ($units === $bytes)
		{
			return [$from + $offset, false];
		}

		if ($offset * 2 <= $units)
		{
			$position = $from;
			$passed = 0;
			while ($passed < $offset)
			{
				$byte = ord($text[$position]);
				if ($byte < 0x80)
				{
					$position++;
					$passed++;
				}
				elseif ($byte < 0xE0)
				{
					$position += 2;
					$passed++;
				}
				elseif ($byte < 0xF0)
				{
					$position += 3;
					$passed++;
				}
				elseif ($passed + 1 === $offset)
				{
					return [$position, true];
				}
				else
				{
					$position += 4;
					$passed += 2;
				}
			}

			return [$position, false];
		}

		$position = $from + $bytes;
		$rest = $units - $offset;
		while ($rest > 0)
		{
			do
			{
				$position--;
			}
			while ((ord($text[$position]) & 0xC0) === 0x80);

			if (ord($text[$position]) < 0xF0)
			{
				$rest--;
			}
			elseif ($rest === 1)
			{
				return [$position, true];
			}
			else
			{
				$rest -= 2;
			}
		}

		return [$position, false];
	}
}
