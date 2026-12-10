<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Model;

use Bitrix\Note\Internal\Collaboration\Crdt\ExcessiveConflictException;
use Bitrix\Note\Internal\Collaboration\Crdt\MalformedUpdateException;
use Bitrix\Note\Internal\Collaboration\Crdt\MemoryGuard;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\DeletedContent;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Content\TypeContent;

/**
 * Puts ready structures into the document and deletes what a delete set or a change covers.
 *
 * The place of an item among concurrent insertions follows YATA with both neighbours that the author saw: the item
 * lands between them, and the items found in between are ordered so that every peer gets the same list whatever
 * the order of arrival.
 */
final class Integrator
{
	/** @var array<string, YType> */
	private array $roots = [];

	/** The anchor of an item that was inserted after the same origin as the item being placed. */
	private const AT_ORIGIN = -1;

	/** Where the deletions of the running transaction go; nothing is recorded while updates are applied. */
	private ?DeleteSet $log = null;

	/**
	 * Concurrent insertions at one place are ordered by walking the items already there, so crafted updates make the
	 * work quadratic in their size. Honest documents walk a few items per placed one; the walk is cut off well above
	 * that rather than let one update hold a process for minutes.
	 */
	private const CONFLICT_STEPS_FLOOR = 1_000_000;
	private const CONFLICT_STEPS_PER_ITEM = 64;

	private int $placedItems = 0;
	private int $conflictSteps = 0;

	public function __construct(private readonly StructStore $store)
	{
	}

	public function root(string $name): YType
	{
		return $this->roots[$name] ??= new YType(YType::UNKNOWN, null, $name);
	}

	public function setLog(?DeleteSet $log): void
	{
		$this->log = $log;
	}

	/**
	 * The structure must be ready: its clock continues its client and everything it refers to is known.
	 *
	 * @throws MalformedUpdateException
	 * @throws ExcessiveConflictException
	 */
	public function integrate(Struct $struct): void
	{
		MemoryGuard::tick();
		if ($struct instanceof Item)
		{
			$this->place($struct);

			return;
		}

		$this->store->append($struct);
	}

	/**
	 * Deletes the live units of the client in [$from, $to); the clocks must be known.
	 */
	public function deleteRange(int $client, int $from, int $to): void
	{
		$clock = $from;
		while ($clock < $to)
		{
			MemoryGuard::tick();
			$struct = $this->store->find($client, $clock);
			$nextClock = $struct->end();
			if ($struct instanceof Item && !$struct->deleted)
			{
				$this->deleteItem($this->cut($struct, $clock, $to));
			}
			$clock = $nextClock;
		}
	}

	/**
	 * Marks the item deleted together with everything inside the type it holds.
	 */
	public function deleteItem(Item $item): void
	{
		$queue = [$item];
		for ($i = 0; $i < count($queue); $i++)
		{
			MemoryGuard::tick();
			$current = $queue[$i];
			if ($current->deleted)
			{
				continue;
			}

			$current->deleted = true;
			$this->log?->add($current->client, $current->clock, $current->length);
			if ($current->content instanceof TypeContent)
			{
				array_push($queue, ...$this->liveItemsOf($current->content->type));
			}
		}
	}

	/**
	 * The part of the item that lies in [$from, $to), cut out of it when the item is longer.
	 */
	private function cut(Item $item, int $from, int $to): Item
	{
		$part = $item->clock < $from ? $this->store->split($item, $from - $item->clock) : $item;
		if ($part->end() > $to)
		{
			$this->store->split($part, $to - $part->clock);
		}

		return $part;
	}

	/**
	 * Children of the list and every entry of the keys, deleted ones left out.
	 *
	 * @return list<Item>
	 */
	private function liveItemsOf(YType $type): array
	{
		$items = [];
		for ($child = $type->start; $child !== null; $child = $child->right)
		{
			if (!$child->deleted)
			{
				MemoryGuard::beforeAppend(count($items));
				$items[] = $child;
			}
		}
		foreach ($type->map as $newest)
		{
			for ($entry = $newest; $entry !== null; $entry = $entry->left)
			{
				if (!$entry->deleted)
				{
					MemoryGuard::beforeAppend(count($items));
					$items[] = $entry;
				}
			}
		}

		return $items;
	}

	/**
	 * @throws MalformedUpdateException
	 * @throws ExcessiveConflictException
	 */
	private function place(Item $item): void
	{
		$origin = $item->originClient < 0 ? null : $this->endOfUnit($item->originClient, $item->originClock);
		$rightOrigin = $item->rightClient < 0 ? null : $this->startOfUnit($item->rightClient, $item->rightClock);

		$this->placedItems++;
		$type = $this->typeFor($item, $origin, $rightOrigin);
		if ($type === null)
		{
			// what the item lies in has been collected: only its clocks are kept
			$this->store->append(new GcStruct($item->client, $item->clock, $item->length));

			return;
		}

		$item->parent = $type;
		if ($item->content instanceof TypeContent)
		{
			$item->content->type->item = $item;
		}

		// with a type found, the neighbours are items
		$origin = $origin instanceof Item ? $origin : null;
		$this->insertAfter($item, $this->leftNeighbourOf($item, $origin, $rightOrigin));
		$this->store->append($item);
		$this->settleDeletion($item);
	}

	/**
	 * The structure whose last unit is the clock, cut off from what follows.
	 */
	private function endOfUnit(int $client, int $clock): Struct
	{
		$struct = $this->store->find($client, $clock);
		if ($struct instanceof Item && $clock + 1 < $struct->end())
		{
			$this->store->split($struct, $clock + 1 - $struct->clock);
		}

		return $struct;
	}

	/**
	 * The structure whose first unit is the clock, cut off from what precedes.
	 */
	private function startOfUnit(int $client, int $clock): Struct
	{
		$struct = $this->store->find($client, $clock);

		return $struct instanceof Item && $struct->clock !== $clock
			? $this->store->split($struct, $clock - $struct->clock)
			: $struct;
	}

	/**
	 * The type the item goes into, null when the item lies in collected content.
	 *
	 * @throws MalformedUpdateException
	 */
	private function typeFor(Item $item, ?Struct $origin, ?Struct $rightOrigin): ?YType
	{
		if ($origin instanceof GcStruct || $rightOrigin instanceof GcStruct)
		{
			return null;
		}

		if ($item->parentName !== null)
		{
			return $this->root($item->parentName);
		}

		if ($item->parentClient < 0)
		{
			// neither parent nor key is written: they are those of the neighbour, the left one first
			$neighbour = $origin ?? $rightOrigin;
			if (!$neighbour instanceof Item || $neighbour->parent === null)
			{
				throw new MalformedUpdateException('A structure has neither a parent nor neighbours');
			}
			$item->parentSub = $neighbour->parentSub;

			return $neighbour->parent;
		}

		$holder = $this->store->find($item->parentClient, $item->parentClock);
		if ($holder instanceof GcStruct)
		{
			return null;
		}
		if ($holder instanceof Item)
		{
			if ($holder->content instanceof TypeContent)
			{
				return $holder->content->type;
			}
			// a deleted type that a client has written without its content is collected as well
			if ($holder->content instanceof DeletedContent)
			{
				return null;
			}
		}

		throw new MalformedUpdateException('The parent of a structure is not a type');
	}

	/**
	 * Which item ends up directly to the left of the new one, null for the start of its sequence.
	 *
	 * The new item goes after the last item of the contested run that its client yields to: an entry made after the
	 * same origin by a client with a smaller id. Whatever directly continues the entries the new item stands after
	 * comes before it too, so the place then moves over every item anchored at or before it.
	 */
	private function leftNeighbourOf(Item $item, ?Item $origin, ?Struct $rightOrigin): ?Item
	{
		[$contested, $anchors] = $this->contestedRun($item, $origin, $rightOrigin);

		$place = -1;
		foreach ($contested as $position => $other)
		{
			if ($anchors[$position] === self::AT_ORIGIN && $other->client < $item->client)
			{
				$place = $position;
			}
		}
		for ($position = $place + 1, $count = count($contested); $position < $count; $position++)
		{
			if ($anchors[$position] !== self::AT_ORIGIN && $anchors[$position] <= $place)
			{
				$place = $position;
			}
		}

		return $place === -1 ? $origin : $contested[$place];
	}

	/**
	 * The items between the neighbours the author saw that the new item has to be ordered with, and where each of
	 * them is anchored: at the origin of the new item, or at the position of an earlier item of the run.
	 *
	 * The run ends on an item anchored anywhere else (its author already knew what precedes it) and on an entry
	 * after the same origin by a client with an id not smaller that saw the same right neighbour.
	 *
	 * @return array{0: list<Item>, 1: list<int>}
	 */
	private function contestedRun(Item $item, ?Item $origin, ?Struct $rightOrigin): array
	{
		$contested = [];
		$anchors = [];
		$positions = [];
		$other = $origin !== null ? $origin->right : $this->firstEntry($item->parent, $item->parentSub);
		while ($other !== null && $other !== $rightOrigin)
		{
			$this->conflictSteps++;
			if ($this->conflictSteps > self::CONFLICT_STEPS_FLOOR + self::CONFLICT_STEPS_PER_ITEM * $this->placedItems)
			{
				throw new ExcessiveConflictException('Too many concurrent insertions to order');
			}

			if ($other->originClient < 0)
			{
				$anchor = $origin === null ? self::AT_ORIGIN : null;
			}
			else
			{
				$anchorItem = $this->store->find($other->originClient, $other->originClock);
				$anchor = $anchorItem === $origin ? self::AT_ORIGIN : $positions[spl_object_id($anchorItem)] ?? null;
			}

			$isRival = $anchor === self::AT_ORIGIN && $other->client >= $item->client;
			if ($anchor === null || ($isRival && self::sameRightOrigin($other, $item)))
			{
				break;
			}

			$positions[spl_object_id($other)] = count($contested);
			$contested[] = $other;
			$anchors[] = $anchor;
			$other = $other->right;
		}

		return [$contested, $anchors];
	}

	/**
	 * Links the item into the list or into the chain of its key right after the given item.
	 */
	private function insertAfter(Item $item, ?Item $left): void
	{
		$type = $item->parent;
		$key = $item->parentSub;
		$right = $left !== null ? $left->right : $this->firstEntry($type, $key);

		$item->left = $left;
		$item->right = $right;
		if ($right !== null)
		{
			$right->left = $item;
		}
		if ($left !== null)
		{
			$left->right = $item;
		}
		elseif ($key === null)
		{
			$type->start = $item;
		}
		else
		{
			$type->mapStart[$key] = $item;
		}
		if ($key !== null && $right === null)
		{
			$type->map[$key] = $item;
		}
	}

	/**
	 * What becomes deleted once the item is in place: the item when its content is a deletion, when the type
	 * it lies in is deleted or when it is not the newest entry of its key; the entry the item supersedes otherwise.
	 */
	private function settleDeletion(Item $item): void
	{
		if ($item->content instanceof DeletedContent)
		{
			$item->deleted = true;
		}

		$superseded = $item->parentSub !== null && $item->right === null ? $item->left : null;
		$outdated = $item->parentSub !== null && $item->right !== null;
		$inDeletedType = $item->parent->item?->deleted === true;

		if ($superseded !== null)
		{
			$this->deleteItem($superseded);
		}
		if ($outdated || $inDeletedType)
		{
			$this->deleteItem($item);
		}
	}

	/**
	 * The leftmost item of the list, or of the chain of the key.
	 */
	private function firstEntry(YType $type, ?string $key): ?Item
	{
		return $key === null ? $type->start : $type->mapStart[$key] ?? null;
	}

	private static function sameRightOrigin(Item $a, Item $b): bool
	{
		return $a->rightClient === $b->rightClient
			&& ($a->rightClient < 0 || $a->rightClock === $b->rightClock);
	}
}
