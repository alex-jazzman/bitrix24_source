<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Model\Content;

use Bitrix\Note\Internal\Collaboration\Crdt\Codec\ByteWriter;
use Bitrix\Note\Internal\Collaboration\Crdt\Codec\JsonCodec;

final class EmbedContent extends Content
{
	public function __construct(public readonly mixed $value)
	{
	}

	public function ref(): int
	{
		return self::EMBED;
	}

	public function length(): int
	{
		return 1;
	}

	public function write(ByteWriter $writer): void
	{
		$writer->writeString(JsonCodec::encode($this->value));
	}
}
