<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content;

use Bitrix\Note\Internal\Collaboration\Content\Markdown\JsCompat;

/**
 * Deterministic JSON of a document tree: object keys sorted bytewise, lists kept in order, numbers written the
 * way JS prints them (an integral value as an integer, `-0` as `0`, a fraction as the shortest digits that read
 * back as the same double), no escaping of unicode and slashes. Two trees with the same content give the same
 * bytes whatever the order of keys they were built in and whatever `serialize_precision` is set to.
 *
 * An empty array is a list: the trees this encodes omit empty objects.
 */
final class CanonicalJson
{
	private const MAX_SAFE_INTEGER = 9007199254740992;

	/**
	 * @throws \JsonException a string is not valid UTF-8 or a number is not finite
	 */
	public static function encode(mixed $value): string
	{
		return self::write(self::normalize($value));
	}

	/**
	 * The value in the shape {@see encode()} writes: keys sorted, integral floats and `-0` as integers.
	 * Two values are the same canonical document exactly when their normalized forms are identical.
	 */
	public static function normalize(mixed $value): mixed
	{
		if (is_float($value))
		{
			return is_finite($value) && floor($value) === $value && abs($value) < self::MAX_SAFE_INTEGER
				? (int)$value
				: $value;
		}

		if (!is_array($value))
		{
			return $value;
		}

		if (array_is_list($value))
		{
			return array_map(self::normalize(...), $value);
		}

		// SORT_STRING compares the bytes of the keys, not the locale collation
		ksort($value, SORT_STRING);

		return array_map(self::normalize(...), $value);
	}

	private static function write(mixed $value): string
	{
		if ($value === null)
		{
			return 'null';
		}
		if (is_bool($value))
		{
			return $value ? 'true' : 'false';
		}
		if (is_int($value))
		{
			// the editor holds a JS number: past 2^53 it is a double
			return abs($value) > self::MAX_SAFE_INTEGER ? JsCompat::numberToString((float)$value) : (string)$value;
		}
		if (is_float($value))
		{
			if (!is_finite($value))
			{
				throw new \JsonException('Not a finite number');
			}

			return JsCompat::numberToString($value);
		}
		if (is_string($value))
		{
			return self::writeString($value);
		}
		if (!is_array($value))
		{
			throw new \JsonException('Unsupported value of type ' . get_debug_type($value));
		}

		if (array_is_list($value))
		{
			return '[' . implode(',', array_map(self::write(...), $value)) . ']';
		}

		$members = [];
		foreach ($value as $key => $item)
		{
			$members[] = self::writeString((string)$key) . ':' . self::write($item);
		}

		return '{' . implode(',', $members) . '}';
	}

	private static function writeString(string $value): string
	{
		return json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
	}
}
