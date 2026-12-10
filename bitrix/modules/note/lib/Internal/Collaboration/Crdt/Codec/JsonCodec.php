<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Codec;

use Bitrix\Note\Internal\Collaboration\Crdt\CrdtException;
use Bitrix\Note\Internal\Collaboration\Crdt\MalformedUpdateException;
use Bitrix\Note\Internal\Collaboration\Crdt\MemoryGuard;
use Bitrix\Note\Internal\Collaboration\Crdt\Value\BinaryData;
use Bitrix\Note\Internal\Collaboration\Crdt\Value\Int64;
use Bitrix\Note\Internal\Collaboration\Crdt\Value\JsonObject;
use Bitrix\Note\Internal\Collaboration\Crdt\Value\Undefined;

/**
 * The JSON text that Format, Embed and JSON structures carry, from and to the value model of the engine.
 */
final class JsonCodec
{
	private const MAX_DEPTH = 100;

	private const FLOAT32_MAX = 3.4028234663852886e38;
	/** The memory a list or an object takes decoded and copied, with an entry: 3 bytes of the text for 500 and more. */
	private const DECODED_CONTAINER_BYTES = 1024;
	/** The memory one more entry takes decoded and copied, a key of an object with it. */
	private const DECODED_ENTRY_BYTES = 128;

	/**
	 * @throws MalformedUpdateException
	 */
	public static function decode(string $json): mixed
	{
		// the native decoder cannot be stopped halfway, and the values are copied once more after it
		MemoryGuard::need(self::decodedBytes($json));
		try
		{
			$decoded = json_decode($json, false, self::MAX_DEPTH, JSON_THROW_ON_ERROR);
		}
		catch (\JsonException $exception)
		{
			throw new MalformedUpdateException('A structure holds an invalid JSON', 0, $exception);
		}

		return self::fromDecoded($decoded);
	}

	/**
	 * About the most the values of the JSON take decoded and copied: a list, an object and an entry take hundreds of
	 * bytes for a few of the text, a string no more than its text.
	 */
	private static function decodedBytes(string $json): int
	{
		$length = strlen($json);
		$bytes = $length + self::structureBytes($json, 0, $length);
		if ($bytes < MemoryGuard::AT_ONCE_UNCHECKED || !str_contains($json, '"'))
		{
			return $bytes;
		}

		// the signs inside strings are no structure: only the text between them is counted
		$bytes = $length;
		$offset = 0;
		while ($offset < $length)
		{
			$quote = strpos($json, '"', $offset);
			$end = $quote === false ? $length : $quote;
			$bytes += self::structureBytes($json, $offset, $end - $offset);
			$offset = $end + 1;
			while ($offset < $length)
			{
				$offset += strcspn($json, '"\\', $offset);
				if ($offset >= $length || $json[$offset] === '"')
				{
					$offset++;

					break;
				}
				$offset += 2;
			}
		}

		return $bytes;
	}

	private static function structureBytes(string $json, int $offset, int $length): int
	{
		if ($length <= 0)
		{
			return 0;
		}

		return (substr_count($json, '[', $offset, $length) + substr_count($json, '{', $offset, $length))
			* self::DECODED_CONTAINER_BYTES
			+ (substr_count($json, ',', $offset, $length) + substr_count($json, ':', $offset, $length))
			* self::DECODED_ENTRY_BYTES;
	}

	/**
	 * @throws CrdtException
	 */
	public static function encode(mixed $value): string
	{
		if ($value === null || $value instanceof Undefined)
		{
			return 'null';
		}
		if (is_bool($value))
		{
			return $value ? 'true' : 'false';
		}
		if (is_int($value))
		{
			return (string)$value;
		}
		if ($value instanceof Int64)
		{
			return (string)$value->value;
		}
		if (is_float($value))
		{
			return self::encodeFloat($value);
		}
		if (is_string($value))
		{
			return self::encodeString($value);
		}
		if ($value instanceof BinaryData)
		{
			throw new CrdtException('A byte string cannot be written as JSON');
		}
		if ($value instanceof JsonObject)
		{
			return self::encodeObject($value->toArray());
		}
		if (is_array($value))
		{
			if (!array_is_list($value))
			{
				return self::encodeObject($value);
			}

			return '[' . implode(',', array_map(self::encode(...), $value)) . ']';
		}

		throw new CrdtException('A value of the type ' . get_debug_type($value) . ' cannot be written as JSON');
	}

	public static function encodeString(string $text): string
	{
		try
		{
			return json_encode(
				$text,
				JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_LINE_TERMINATORS | JSON_THROW_ON_ERROR,
			);
		}
		catch (\JsonException $exception)
		{
			throw new CrdtException('A string is not valid UTF-8', 0, $exception);
		}
	}

	/**
	 * The shortest text that reads back as the same number, whatever the precision settings of PHP are.
	 */
	public static function encodeFloat(float $value): string
	{
		if (!is_finite($value))
		{
			return 'null';
		}
		if ($value === floor($value) && abs($value) < 1e15)
		{
			return (string)(int)$value;
		}

		// the shortest digits that read back as the same float
		$text = '';
		for ($precision = 0; $precision <= 16; $precision++)
		{
			$text = sprintf('%.' . $precision . 'e', abs($value));
			if ((float)$text === abs($value))
			{
				break;
			}
		}
		[$mantissa, $exponent] = explode('e', $text);
		$digits = str_replace('.', '', $mantissa);
		$exponent = (int)$exponent;
		$length = strlen($digits);
		$sign = $value < 0 ? '-' : '';

		// the notation of the client: positional between 1e-7 and 1e21, exponential outside
		if ($exponent >= 21 || $exponent < -6)
		{
			$tail = ($exponent < 0 ? '-' : '+') . abs($exponent);

			return $sign . $digits[0] . ($length > 1 ? '.' . substr($digits, 1) : '') . 'e' . $tail;
		}
		if ($exponent < 0)
		{
			return $sign . '0.' . str_repeat('0', -$exponent - 1) . $digits;
		}
		if ($length <= $exponent + 1)
		{
			return $sign . $digits . str_repeat('0', $exponent + 1 - $length);
		}

		return $sign . substr($digits, 0, $exponent + 1) . '.' . substr($digits, $exponent + 1);
	}

	public static function isFloat32Exact(float $value): bool
	{
		if (is_nan($value))
		{
			return false;
		}
		if (is_infinite($value))
		{
			return true;
		}
		if (abs($value) > self::FLOAT32_MAX)
		{
			return false;
		}

		return unpack('G', pack('G', $value))[1] === $value;
	}

	/**
	 * @param array<int|string, mixed> $items
	 */
	private static function encodeObject(array $items): string
	{
		$parts = [];
		foreach ($items as $key => $item)
		{
			$parts[] = self::encodeString((string)$key) . ':' . self::encode($item);
		}

		return '{' . implode(',', $parts) . '}';
	}

	private static function fromDecoded(mixed $decoded): mixed
	{
		if ($decoded instanceof \stdClass)
		{
			$items = [];
			foreach (get_object_vars($decoded) as $key => $item)
			{
				$items[$key] = self::fromDecoded($item);
			}

			return new JsonObject($items);
		}
		if (is_array($decoded))
		{
			return array_map(self::fromDecoded(...), $decoded);
		}

		return $decoded;
	}
}
