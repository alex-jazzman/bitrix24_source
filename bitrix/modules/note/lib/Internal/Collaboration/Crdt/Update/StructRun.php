<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Update;

use Bitrix\Note\Internal\Collaboration\Crdt\MemoryGuard;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Item;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Struct;

/**
 * Consecutive structures of one client that are written as one: a collected range, a range of deleted items, or
 * live items whose content is joined.
 */
final class StructRun
{
	public const LIVE = 0;
	public const DELETED = 1;
	public const COLLECTED = 2;

	public readonly int $clock;

	public int $length;

	/** @var list<Item> the items of the run; empty for a collected one */
	public array $items = [];

	public function __construct(public readonly int $form, Struct $first)
	{
		$this->clock = $first->clock;
		$this->length = $first->length;
		if ($first instanceof Item)
		{
			$this->items[] = $first;
		}
	}

	public function add(Struct $struct): void
	{
		$this->length += $struct->length;
		if ($struct instanceof Item)
		{
			MemoryGuard::beforeAppend(count($this->items));
			$this->items[] = $struct;
		}
	}
}
