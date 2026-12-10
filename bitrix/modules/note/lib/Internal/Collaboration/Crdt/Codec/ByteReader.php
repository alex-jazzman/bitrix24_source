<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Codec;

use Bitrix\Note\Internal\Collaboration\Crdt\MalformedUpdateException;
use Bitrix\Note\Internal\Collaboration\Crdt\MemoryGuard;
use Bitrix\Note\Internal\Collaboration\Crdt\Value\BinaryData;
use Bitrix\Note\Internal\Collaboration\Crdt\Value\Int64;
use Bitrix\Note\Internal\Collaboration\Crdt\Value\JsonObject;
use Bitrix\Note\Internal\Collaboration\Crdt\Value\Undefined;

/**
 * Reads the primitives of the update format. Whatever the bytes are, the only way out is a
 * {@see MalformedUpdateException}.
 */
final class ByteReader
{
	public const MAX_UINT = 9007199254740991;

	private const MAX_ANY_DEPTH = 100;

	private int $position = 0;

	private readonly int $size;

	public function __construct(private readonly string $data)
	{
		$this->size = strlen($data);
	}

	public function remaining(): int
	{
		return $this->size - $this->position;
	}

	public function isAtEnd(): bool
	{
		return $this->position >= $this->size;
	}

	public function readByte(): int
	{
		if ($this->position >= $this->size)
		{
			throw new MalformedUpdateException('The update is truncated');
		}

		return ord($this->data[$this->position++]);
	}

	public function readUint(): int
	{
		$result = 0;
		$shift = 0;
		do
		{
			$byte = $this->readByte();
			$payload = $byte & 0x7F;
			// zero groups past the 53-bit limit are padding and are accepted; only set bits there overflow
			if ($payload !== 0)
			{
				if ($shift > 49)
				{
					throw new MalformedUpdateException('A number is out of range');
				}
				$result |= $payload << $shift;
			}
			$shift += 7;
			if ($shift > 70)
			{
				throw new MalformedUpdateException('A number is out of range');
			}
		}
		while (($byte & 0x80) !== 0);

		if ($result > self::MAX_UINT)
		{
			throw new MalformedUpdateException('A number is out of range');
		}

		return $result;
	}

	/**
	 * A count of the items that follow: every item takes at least one byte, so a count that exceeds the rest of
	 * the data is refused before anything is allocated for it.
	 */
	public function readCount(): int
	{
		$count = $this->readUint();
		if ($count > $this->remaining())
		{
			throw new MalformedUpdateException('A count exceeds the size of the data');
		}

		return $count;
	}

	/**
	 * @return int|float the negative zero of the format is a float, the rest are integers
	 */
	public function readInt(): int|float
	{
		$byte = $this->readByte();
		$negative = ($byte & 0x40) !== 0;
		$result = $byte & 0x3F;
		$shift = 6;
		while (($byte & 0x80) !== 0)
		{
			$byte = $this->readByte();
			$payload = $byte & 0x7F;
			if ($payload !== 0)
			{
				if ($shift > 49)
				{
					throw new MalformedUpdateException('A number is out of range');
				}
				$result |= $payload << $shift;
			}
			$shift += 7;
			if ($shift > 70)
			{
				throw new MalformedUpdateException('A number is out of range');
			}
		}
		if ($result > self::MAX_UINT)
		{
			throw new MalformedUpdateException('A number is out of range');
		}

		if ($negative)
		{
			return $result === 0 ? -0.0 : -$result;
		}

		return $result;
	}

	public function readBytes(int $length): string
	{
		if ($length > $this->remaining())
		{
			throw new MalformedUpdateException('The update is truncated');
		}
		$bytes = substr($this->data, $this->position, $length);
		$this->position += $length;

		return $bytes;
	}

	public function readVarBytes(): string
	{
		return $this->readBytes($this->readUint());
	}

	public function readString(): string
	{
		$text = $this->readBytes($this->readUint());
		if (!mb_check_encoding($text, 'UTF-8'))
		{
			throw new MalformedUpdateException('A string is not valid UTF-8');
		}

		return $text;
	}

	public function readAny(int $depth = 1): mixed
	{
		if ($depth > self::MAX_ANY_DEPTH)
		{
			throw new MalformedUpdateException('A value is nested too deep');
		}

		switch ($this->readByte())
		{
			case 127:
				return Undefined::instance();
			case 126:
				return null;
			case 125:
				return $this->readInt();
			case 124:
				return unpack('G', $this->readBytes(4))[1];
			case 123:
				return unpack('E', $this->readBytes(8))[1];
			case 122:
				return new Int64(unpack('J', $this->readBytes(8))[1]);
			case 121:
				return false;
			case 120:
				return true;
			case 119:
				return $this->readString();
			case 118:
				$items = [];
				for ($count = $this->readCount(); $count > 0; $count--)
				{
					MemoryGuard::beforeAppend(count($items));
					$key = $this->readString();
					$items[$key] = $this->readAny($depth + 1);
				}

				return new JsonObject($items);
			case 117:
				$items = [];
				for ($count = $this->readCount(); $count > 0; $count--)
				{
					MemoryGuard::beforeAppend(count($items));
					$items[] = $this->readAny($depth + 1);
				}

				return $items;
			case 116:
				return new BinaryData($this->readVarBytes());
			default:
				throw new MalformedUpdateException('A value has an unknown tag');
		}
	}
}
