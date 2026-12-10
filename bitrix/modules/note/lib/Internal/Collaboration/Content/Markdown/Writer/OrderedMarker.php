<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Writer;

use Bitrix\Note\Internal\Collaboration\Content\Markdown\JsCompat;

/**
 * The number in front of an ordered list item: `7.`, `b.`, `IV.`. The position is `start + index` as a JS
 * number, so it may be fractional, negative or NaN; the letter and roman forms have no digit for such positions
 * and write what the editor writes (`undefined`, an empty string).
 */
final class OrderedMarker
{
	/** letters of one, five and ten for the hundreds, tens and units of a roman numeral */
	private const ROMAN_DIGITS = [['c', 'd', 'm'], ['x', 'l', 'c'], ['i', 'v', 'x']];

	/** a guard against a hostile `start`: thousands written as `m` stop here */
	private const MAX_THOUSANDS = 10000;

	public static function label(mixed $start, int $index, mixed $type): string
	{
		$position = (JsCompat::isTruthy($start) ? JsCompat::toNumber($start) : 1.0) + $index;

		return match ($type)
		{
			'a' => self::alphabetic($position),
			'A' => strtoupper(self::alphabetic($position)),
			'i' => self::roman($position),
			'I' => strtoupper(self::roman($position)),
			default => JsCompat::numberToString($position),
		} . '. ';
	}

	private static function alphabetic(float $position): string
	{
		if (!is_finite($position) || floor($position) !== $position || $position < 1)
		{
			return 'undefined';
		}
		if ($position <= 26)
		{
			return chr(96 + (int)$position);
		}

		$rest = $position - 1;
		$high = floor($rest / 26);
		$low = (int)fmod($rest, 26) + 1;

		return ($high <= 26 ? chr(96 + (int)$high) : 'undefined') . chr(96 + $low);
	}

	private static function roman(float $position): string
	{
		if (!is_finite($position) || $position < 1)
		{
			return '';
		}

		$whole = floor($position);
		$text = str_repeat('m', (int)min(floor($whole / 1000), self::MAX_THOUSANDS));
		$below = (int)fmod($whole, 1000);
		foreach (self::ROMAN_DIGITS as $place => [$one, $five, $ten])
		{
			$digit = intdiv($below, [100, 10, 1][$place]) % 10;
			$text .= match (true)
			{
				$digit === 9 => $one . $ten,
				$digit === 4 => $one . $five,
				$digit >= 5 => $five . str_repeat($one, $digit - 5),
				default => str_repeat($one, $digit),
			};
		}

		return $text;
	}
}
