<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown;

/**
 * Pieces of JavaScript semantics the client renderer relies on and PHP does not share: what counts
 * as whitespace, which values are truthy, how a value becomes a number or a string, how long a
 * string is. The byte-exact markdown depends on every one of them.
 */
final class JsCompat
{
	private const MAX_SAFE_INTEGER = 9007199254740992;

	/**
	 * Body of a regex character class that matches what JS `\s` matches. PHP `\s` is narrower
	 * (ASCII only) and misses no-break space, the unicode spaces and the byte order mark.
	 */
	public const WS = '\t\n\x{0B}\f\r \x{00A0}\x{1680}\x{2000}-\x{200A}'
		. '\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}';

	/**
	 * JS `String.prototype.trim`.
	 */
	public static function trim(string $text): string
	{
		return preg_replace('/^[' . self::WS . ']+|[' . self::WS . ']+\z/u', '', $text) ?? $text;
	}

	/**
	 * Length in UTF-16 code units, what JS `string.length` returns. Expects valid UTF-8.
	 */
	public static function length(string $text): int
	{
		$codePoints = mb_strlen($text, 'UTF-8');
		if ($codePoints === strlen($text))
		{
			return $codePoints;
		}

		return $codePoints + (int)preg_match_all('/[\xF0-\xF4]/', $text);
	}

	/**
	 * JS truthiness: null, false, 0, NaN and '' are falsy, everything else (including an empty
	 * array, which stands for an empty JS array or object) is truthy.
	 */
	public static function isTruthy(mixed $value): bool
	{
		if (is_array($value))
		{
			return true;
		}
		if (is_float($value))
		{
			return $value !== 0.0 && !is_nan($value);
		}
		if (is_string($value))
		{
			return $value !== '';
		}

		return (bool)$value;
	}

	/**
	 * JS `Number(value)`.
	 */
	public static function toNumber(mixed $value): float
	{
		if ($value === null || $value === false)
		{
			return 0.0;
		}
		if ($value === true)
		{
			return 1.0;
		}
		if (is_int($value) || is_float($value))
		{
			return (float)$value;
		}
		if (is_array($value))
		{
			if ($value === [])
			{
				return 0.0;
			}

			// An array becomes its comma joined string, an object has no usable string at all.
			return array_is_list($value) ? self::stringToNumber(self::toString($value)) : NAN;
		}

		return self::stringToNumber((string)$value);
	}

	/**
	 * JS `String(value)` for the values a document attribute can hold.
	 */
	public static function toString(mixed $value): string
	{
		return match (true)
		{
			$value === null => 'null',
			$value === true => 'true',
			$value === false => 'false',
			is_int($value), is_float($value) => self::numberToString($value),
			is_array($value) => array_is_list($value)
				? implode(
					',',
					array_map(static fn ($item): string => $item === null ? '' : self::toString($item), $value),
				)
				: '[object Object]',
			default => (string)$value,
		};
	}

	/**
	 * JS `Number.prototype.toString()`: the shortest digits that read back as the same double,
	 * positional notation for exponents from -7 to 20, exponential outside.
	 */
	public static function numberToString(float|int $number): string
	{
		if (is_int($number))
		{
			if (abs($number) <= self::MAX_SAFE_INTEGER)
			{
				return (string)$number;
			}

			// JS has no integers: past 2^53 the number is the nearest double
			$number = (float)$number;
		}
		if (is_nan($number))
		{
			return 'NaN';
		}
		if (is_infinite($number))
		{
			return $number > 0 ? 'Infinity' : '-Infinity';
		}
		if ($number === 0.0)
		{
			return '0';
		}

		$sign = $number < 0 ? '-' : '';
		$abs = abs($number);
		$scientific = '';
		for ($precision = 0; $precision <= 16; $precision++)
		{
			$scientific = sprintf('%.' . $precision . 'e', $abs);
			if ((float)$scientific === $abs)
			{
				break;
			}
		}

		[$mantissa, $exponent] = explode('e', $scientific);
		$digits = rtrim(str_replace('.', '', $mantissa), '0');
		$digits = $digits === '' ? '0' : $digits;
		$digitCount = strlen($digits);
		$point = (int)$exponent + 1;

		if ($digitCount <= $point && $point <= 21)
		{
			return $sign . $digits . str_repeat('0', $point - $digitCount);
		}
		if ($point > 0 && $point <= 21)
		{
			return $sign . substr($digits, 0, $point) . '.' . substr($digits, $point);
		}
		if ($point > -6 && $point <= 0)
		{
			return $sign . '0.' . str_repeat('0', -$point) . $digits;
		}

		$power = $point - 1;
		$powerText = ($power < 0 ? '-' : '+') . abs($power);
		if ($digitCount === 1)
		{
			return $sign . $digits . 'e' . $powerText;
		}

		return $sign . $digits[0] . '.' . substr($digits, 1) . 'e' . $powerText;
	}

	private static function stringToNumber(string $text): float
	{
		$text = self::trim($text);
		if ($text === '')
		{
			return 0.0;
		}

		if (preg_match('/^0[xX]([0-9a-fA-F]+)\z/', $text, $m) === 1)
		{
			return (float)hexdec($m[1]);
		}
		if (preg_match('/^0[bB]([01]+)\z/', $text, $m) === 1)
		{
			return (float)bindec($m[1]);
		}
		if (preg_match('/^0[oO]([0-7]+)\z/', $text, $m) === 1)
		{
			return (float)octdec($m[1]);
		}
		if ($text === 'Infinity' || $text === '+Infinity')
		{
			return INF;
		}
		if ($text === '-Infinity')
		{
			return -INF;
		}
		if (preg_match('/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?\z/', $text) === 1)
		{
			return (float)$text;
		}

		return NAN;
	}
}
