<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Model;

use Bitrix\Note\Internal\Collaboration\Crdt\CrdtException;

/**
 * The integrated structures of a document: for every client a list ordered by clock without gaps, so the state of
 * the client is the end of its last structure and a structure is found by a binary search.
 */
final class StructStore
{
	/** A cut inserts a structure into the list of its client, so the list is kept in chunks and a cut moves one. */
	private const CHUNK = 256;

	/** @var array<int, list<list<Struct>>> */
	private array $chunks = [];

	/** @var array<int, list<int>> the clock of the first structure of every chunk */
	private array $firsts = [];

	/** @var array<int, int> */
	private array $states = [];

	public function state(int $client): int
	{
		return $this->states[$client] ?? 0;
	}

	/**
	 * @return array<int, int>
	 */
	public function states(): array
	{
		return $this->states;
	}

	/**
	 * @return list<int>
	 */
	public function clients(): array
	{
		return array_keys($this->chunks);
	}

	/**
	 * @return list<Struct>
	 */
	public function structsOf(int $client): array
	{
		return array_merge(...$this->chunks[$client] ?? []);
	}

	public function append(Struct $struct): void
	{
		if ($struct->clock !== $this->state($struct->client))
		{
			throw new CrdtException('A structure does not continue the clocks of its client');
		}
		$client = $struct->client;
		$last = count($this->chunks[$client] ?? []) - 1;
		if ($last < 0 || count($this->chunks[$client][$last]) >= self::CHUNK)
		{
			$this->chunks[$client][] = [$struct];
			$this->firsts[$client][] = $struct->clock;
		}
		else
		{
			$this->chunks[$client][$last][] = $struct;
		}
		$this->states[$client] = $struct->clock + $struct->length;
	}

	/**
	 * Index of the structure that holds the clock in the list of its client. The clock must be known.
	 */
	public function indexOf(int $client, int $clock): int
	{
		[$chunk, $index] = $this->locate($client, $clock);
		for ($i = 0; $i < $chunk; $i++)
		{
			$index += count($this->chunks[$client][$i]);
		}

		return $index;
	}

	public function find(int $client, int $clock): Struct
	{
		[$chunk, $index] = $this->locate($client, $clock);

		return $this->chunks[$client][$chunk][$index];
	}

	/**
	 * @return array{0: int, 1: int} the chunk that holds the clock and the index of the structure in it
	 */
	private function locate(int $client, int $clock): array
	{
		$firsts = $this->firsts[$client] ?? [];
		$chunk = -1;
		$low = 0;
		$high = count($firsts) - 1;
		while ($low <= $high)
		{
			$middle = ($low + $high) >> 1;
			if ($firsts[$middle] <= $clock)
			{
				$chunk = $middle;
				$low = $middle + 1;
			}
			else
			{
				$high = $middle - 1;
			}
		}

		$list = $chunk < 0 ? [] : $this->chunks[$client][$chunk];
		$low = 0;
		$high = count($list) - 1;
		while ($low <= $high)
		{
			$middle = ($low + $high) >> 1;
			$struct = $list[$middle];
			if ($clock < $struct->clock)
			{
				$high = $middle - 1;
			}
			elseif ($clock >= $struct->clock + $struct->length)
			{
				$low = $middle + 1;
			}
			else
			{
				return [$chunk, $middle];
			}
		}

		throw new CrdtException("The clock {$clock} of the client {$client} is unknown");
	}

	/**
	 * Cuts the item so that the right part starts at $offset units; both parts stay in the lists of the document.
	 *
	 * @return Item the right part
	 */
	public function split(Item $item, int $offset): Item
	{
		$right = new Item($item->client, $item->clock + $offset, $item->content->split($offset));
		$right->originClient = $item->client;
		$right->originClock = $item->clock + $offset - 1;
		$right->rightClient = $item->rightClient;
		$right->rightClock = $item->rightClock;
		$right->parent = $item->parent;
		$right->parentSub = $item->parentSub;
		$right->deleted = $item->deleted;
		$right->left = $item;
		$right->right = $item->right;
		if ($item->right !== null)
		{
			$item->right->left = $right;
		}
		elseif ($item->parentSub !== null && $item->parent !== null)
		{
			$item->parent->map[$item->parentSub] = $right;
		}
		$item->right = $right;
		$item->length = $offset;

		$client = $item->client;
		[$chunk, $index] = $this->locate($client, $item->clock);
		if ($index === count($this->chunks[$client][$chunk]) - 1)
		{
			$this->chunks[$client][$chunk][] = $right;
		}
		else
		{
			array_splice($this->chunks[$client][$chunk], $index + 1, 0, [$right]);
		}
		if (count($this->chunks[$client][$chunk]) > 2 * self::CHUNK)
		{
			$tail = array_splice($this->chunks[$client][$chunk], self::CHUNK);
			array_splice($this->chunks[$client], $chunk + 1, 0, [$tail]);
			array_splice($this->firsts[$client], $chunk + 1, 0, [$tail[0]->clock]);
		}

		return $right;
	}
}
