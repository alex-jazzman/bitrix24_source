<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Model\Content;

use Bitrix\Note\Internal\Collaboration\Crdt\Codec\ByteWriter;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\YType;

final class TypeContent extends Content
{
	public function __construct(public readonly YType $type)
	{
	}

	public function ref(): int
	{
		return self::TYPE;
	}

	public function length(): int
	{
		return 1;
	}

	public function write(ByteWriter $writer): void
	{
		$writer->writeUint($this->type->typeRef);
		if ($this->type->typeRef === YType::ELEMENT || $this->type->typeRef === YType::HOOK)
		{
			$writer->writeString((string)$this->type->nodeName);
		}
	}
}
