<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Model\Content;

use Bitrix\Note\Internal\Collaboration\Crdt\Codec\ByteWriter;

final class AnyContent extends Content
{
	/**
	 * @param list<mixed> $values
	 */
	public function __construct(private array $values)
	{
	}

	/**
	 * @return list<mixed>
	 */
	public function values(): array
	{
		return $this->values;
	}

	public function ref(): int
	{
		return self::ANY;
	}

	public function length(): int
	{
		return count($this->values);
	}

	public function split(int $offset): static
	{
		$rest = new self(array_slice($this->values, $offset));
		$this->values = array_slice($this->values, 0, $offset);

		return $rest;
	}

	public function write(ByteWriter $writer): void
	{
		$writer->writeUint(count($this->values));
		foreach ($this->values as $value)
		{
			$writer->writeAny($value);
		}
	}
}
