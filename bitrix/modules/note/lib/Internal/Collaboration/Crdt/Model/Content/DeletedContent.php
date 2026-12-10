<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Model\Content;

use Bitrix\Note\Internal\Collaboration\Crdt\Codec\ByteWriter;

final class DeletedContent extends Content
{
	public function __construct(private int $length)
	{
	}

	public function ref(): int
	{
		return self::DELETED;
	}

	public function length(): int
	{
		return $this->length;
	}

	public function isCountable(): bool
	{
		return false;
	}

	public function split(int $offset): static
	{
		$rest = new self($this->length - $offset);
		$this->length = $offset;

		return $rest;
	}

	public function write(ByteWriter $writer): void
	{
		$writer->writeUint($this->length);
	}
}
