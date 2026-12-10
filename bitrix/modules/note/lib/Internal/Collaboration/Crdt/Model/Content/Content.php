<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Model\Content;

use Bitrix\Note\Internal\Collaboration\Crdt\Codec\ByteWriter;

/**
 * What a structure carries. The length is counted in clocks: UTF-16 units of a string, values of an array.
 */
abstract class Content
{
	public const DELETED = 1;
	public const JSON = 2;
	public const BINARY = 3;
	public const STRING = 4;
	public const EMBED = 5;
	public const FORMAT = 6;
	public const TYPE = 7;
	public const ANY = 8;

	abstract public function ref(): int;

	abstract public function length(): int;

	abstract public function write(ByteWriter $writer): void;

	/**
	 * Whether the units are counted by an index into the visible content of a list.
	 */
	public function isCountable(): bool
	{
		return true;
	}

	/**
	 * Keeps the first $offset units and returns the rest as a content of its own.
	 */
	public function split(int $offset): static
	{
		throw new \LogicException('This content cannot be split');
	}
}
