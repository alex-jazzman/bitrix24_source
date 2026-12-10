<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Model\Content;

use Bitrix\Note\Internal\Collaboration\Crdt\Codec\ByteWriter;

final class BinaryContent extends Content
{
	public function __construct(public readonly string $bytes)
	{
	}

	public function ref(): int
	{
		return self::BINARY;
	}

	public function length(): int
	{
		return 1;
	}

	public function write(ByteWriter $writer): void
	{
		$writer->writeVarBytes($this->bytes);
	}
}
