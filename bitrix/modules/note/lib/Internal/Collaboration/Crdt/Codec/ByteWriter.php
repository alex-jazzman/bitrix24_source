<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Codec;

use Bitrix\Note\Internal\Collaboration\Crdt\CrdtException;
use Bitrix\Note\Internal\Collaboration\Crdt\Value\BinaryData;
use Bitrix\Note\Internal\Collaboration\Crdt\Value\Int64;
use Bitrix\Note\Internal\Collaboration\Crdt\Value\JsonObject;
use Bitrix\Note\Internal\Collaboration\Crdt\Value\Undefined;

/**
 * Writes the primitives of the update format.
 */
final class ByteWriter
{
	private const INT_MAX = 2147483647;

	private string $buffer = '';

	public function toString(): string
	{
		return $this->buffer;
	}

	public function writeByte(int $byte): void
	{
		$this->buffer .= chr($byte);
	}

	public function writeUint(int $value): void
	{
		if ($value < 0)
		{
			throw new CrdtException('A negative number cannot be written as unsigned');
		}
		while ($value > 0x7F)
		{
			$this->buffer .= chr(0x80 | ($value & 0x7F));
			$value >>= 7;
		}
		$this->buffer .= chr($value);
	}

	public function writeInt(int|float $value): void
	{
		$negative = $value < 0 || ($value === 0.0 && fdiv(1.0, $value) < 0);
		$magnitude = (int)abs($value);
		$byte = $magnitude & 0x3F;
		$magnitude >>= 6;
		if ($negative)
		{
			$byte |= 0x40;
		}
		if ($magnitude > 0)
		{
			$byte |= 0x80;
		}
		$this->buffer .= chr($byte);
		while ($magnitude > 0)
		{
			$byte = $magnitude & 0x7F;
			$magnitude >>= 7;
			$this->buffer .= chr($magnitude > 0 ? $byte | 0x80 : $byte);
		}
	}

	public function writeBytes(string $bytes): void
	{
		$this->buffer .= $bytes;
	}

	public function writeVarBytes(string $bytes): void
	{
		$this->writeUint(strlen($bytes));
		$this->buffer .= $bytes;
	}

	public function writeString(string $text): void
	{
		$this->writeUint(strlen($text));
		$this->buffer .= $text;
	}

	public function writeAny(mixed $value): void
	{
		if ($value === null)
		{
			$this->buffer .= "\x7E";
		}
		elseif ($value instanceof Undefined)
		{
			$this->buffer .= "\x7F";
		}
		elseif (is_bool($value))
		{
			$this->buffer .= $value ? "\x78" : "\x79";
		}
		elseif (is_string($value))
		{
			$this->buffer .= "\x77";
			$this->writeString($value);
		}
		elseif (is_int($value) || is_float($value))
		{
			$this->writeNumber($value);
		}
		elseif ($value instanceof Int64)
		{
			$this->buffer .= "\x7A" . pack('J', $value->value);
		}
		elseif ($value instanceof BinaryData)
		{
			$this->buffer .= "\x74";
			$this->writeVarBytes($value->bytes);
		}
		elseif ($value instanceof JsonObject)
		{
			$this->writeObject($value->toArray());
		}
		elseif (is_array($value))
		{
			if (array_is_list($value))
			{
				$this->buffer .= "\x75";
				$this->writeUint(count($value));
				foreach ($value as $item)
				{
					$this->writeAny($item);
				}
			}
			else
			{
				$this->writeObject($value);
			}
		}
		else
		{
			throw new CrdtException('A value of the type ' . get_debug_type($value) . ' cannot be written');
		}
	}

	/**
	 * The tag is chosen by the value and never by the PHP type, so 2 and 2.0 produce identical bytes: whole numbers
	 * within the 32-bit range become a varInt, other numbers that survive a float32 round trip become float32, and
	 * everything else is stored as float64.
	 */
	private function writeNumber(int|float $value): void
	{
		if (is_int($value))
		{
			if ($value >= -self::INT_MAX && $value <= self::INT_MAX)
			{
				$this->buffer .= "\x7D";
				$this->writeInt($value);

				return;
			}
			$value = (float)$value;
		}

		if (is_finite($value) && $value === floor($value) && abs($value) <= self::INT_MAX)
		{
			$this->buffer .= "\x7D";
			$this->writeInt($value);
		}
		elseif (JsonCodec::isFloat32Exact($value))
		{
			$this->buffer .= "\x7C" . pack('G', $value);
		}
		else
		{
			$this->buffer .= "\x7B" . pack('E', $value);
		}
	}

	/**
	 * @param array<int|string, mixed> $items
	 */
	private function writeObject(array $items): void
	{
		$this->buffer .= "\x76";
		$this->writeUint(count($items));
		foreach ($items as $key => $item)
		{
			$this->writeString((string)$key);
			$this->writeAny($item);
		}
	}
}
