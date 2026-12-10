<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Model\Content;

use Bitrix\Note\Internal\Collaboration\Crdt\Codec\ByteWriter;
use Bitrix\Note\Internal\Collaboration\Crdt\Codec\JsonCodec;

/**
 * A formatting marker of a text: from here on the key has this value, null takes it off.
 */
final class FormatContent extends Content
{
	public function __construct(public readonly string $key, public readonly mixed $value)
	{
	}

	public function ref(): int
	{
		return self::FORMAT;
	}

	public function length(): int
	{
		return 1;
	}

	public function isCountable(): bool
	{
		return false;
	}

	public function write(ByteWriter $writer): void
	{
		$writer->writeString($this->key);
		$writer->writeString(JsonCodec::encode($this->value));
	}
}
