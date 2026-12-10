<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Model;

/**
 * A container: the root type of a document or the type that an item holds. It keeps two independent sets of
 * items: a list (items without a key, left to right) and a map (a chain of items per key; the rightmost one is the
 * value of the key unless it is deleted).
 */
final class YType
{
	public const ARRAY = 0;
	public const MAP = 1;
	public const TEXT = 2;
	public const ELEMENT = 3;
	public const FRAGMENT = 4;
	public const HOOK = 5;
	public const XML_TEXT = 6;

	/** The kind of a root type is decided by whoever reads it. */
	public const UNKNOWN = -1;

	public ?Item $item = null;

	public ?Item $start = null;

	/** @var array<int|string, Item> the rightmost item of the chain of every key */
	public array $map = [];

	/** @var array<int|string, Item> the leftmost item of the chain of every key */
	public array $mapStart = [];

	public function __construct(
		public readonly int $typeRef,
		public readonly ?string $nodeName = null,
		public readonly ?string $rootName = null,
	)
	{
	}
}
