<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt;

use Bitrix\Note\Internal\Collaboration\Crdt\Model\DeleteSet;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\GcStruct;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Integrator;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Item;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Struct;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\StructStore;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\YType;
use Bitrix\Note\Internal\Collaboration\Crdt\Update\DecodedUpdate;
use Bitrix\Note\Internal\Collaboration\Crdt\Update\UpdateDecoder;
use Bitrix\Note\Internal\Collaboration\Crdt\Update\UpdateEncoder;
use Bitrix\Note\Internal\Collaboration\Crdt\Xml\XmlElement;
use Bitrix\Note\Internal\Collaboration\Crdt\Xml\XmlFragment;
use Bitrix\Note\Internal\Collaboration\Crdt\Xml\XmlText;
use Bitrix\Note\Internal\Collaboration\Crdt\Xml\ForeignNode;

/**
 * A collaborative document: the structures received from the clients and made here, the structures that wait for
 * what they depend on, the deletions that wait for their structures.
 *
 * After any exception thrown while an update is applied or a transaction runs the document is unusable: whoever
 * got the exception builds a new one.
 */
final class Doc
{
	private const MAX_CLIENT_ID = 0xFFFFFFFF;

	private readonly StructStore $store;

	private readonly Integrator $integrator;

	private int $clientId;

	/** @var array<int, list<Struct>> structures that cannot be integrated yet, by client, ordered by clock */
	private array $pending = [];

	private ?DeleteSet $pendingDeleteSet = null;

	private ?Transaction $transaction = null;

	/**
	 * @throws CrdtException when the platform has no 64-bit integers
	 */
	public function __construct()
	{
		if (PHP_INT_SIZE < 8)
		{
			throw new CrdtException('The engine needs 64-bit integers');
		}

		$this->store = new StructStore();
		$this->integrator = new Integrator($this->store);
		$this->clientId = random_int(0, self::MAX_CLIENT_ID);
	}

	public function clientId(): int
	{
		return $this->clientId;
	}

	/**
	 * @throws CrdtException
	 */
	public function setClientId(int $clientId): void
	{
		if ($clientId < 0 || $clientId > self::MAX_CLIENT_ID)
		{
			throw new CrdtException('A client id is out of the range of 32 bits');
		}
		$this->clientId = $clientId;
	}

	/**
	 * A random client id that the document has not seen: neither in the integrated structures nor in the waiting ones.
	 */
	public function generateUnusedClientId(): int
	{
		do
		{
			$clientId = random_int(0, self::MAX_CLIENT_ID);
		}
		while ($this->store->state($clientId) > 0 || isset($this->pending[$clientId]));

		return $clientId;
	}

	/**
	 * @throws MalformedUpdateException
	 * @throws UnsupportedContentException
	 */
	public function applyUpdateBase64(string $base64): void
	{
		$bytes = strlen($base64) % 4 === 0 ? base64_decode($base64, true) : false;
		if ($bytes === false)
		{
			throw new MalformedUpdateException('The update is not valid base64');
		}

		$this->applyUpdate($bytes);
	}

	/**
	 * The bytes are taken apart before the document changes: a malformed update leaves it as it was.
	 *
	 * @throws MalformedUpdateException
	 * @throws UnsupportedContentException
	 */
	public function applyUpdate(string $bytes): void
	{
		if ($this->transaction !== null)
		{
			throw new CrdtException('An update cannot be applied inside a transaction');
		}

		$this->apply(UpdateDecoder::decode($bytes));
	}

	public function hasPendingStructs(): bool
	{
		return $this->pending !== [];
	}

	public function hasPendingDeleteSet(): bool
	{
		return $this->pendingDeleteSet !== null;
	}

	/**
	 * The root fragment of the name; a document that has none gives an empty one.
	 */
	public function getXmlFragment(string $name): XmlFragment
	{
		return new XmlFragment($this, $this->integrator->root($name));
	}

	/**
	 * The root text of the name.
	 */
	public function getXmlText(string $name): XmlText
	{
		return new XmlText($this, $this->integrator->root($name));
	}

	/**
	 * Runs the changes and gives what a client needs to get to the new state.
	 *
	 * @param callable(Transaction): void $changes
	 * @return string|null a V1 update, null when nothing has changed
	 * @throws CrdtException when called inside another transaction
	 */
	public function transact(callable $changes): ?string
	{
		if ($this->transaction !== null)
		{
			throw new CrdtException('Transactions cannot be nested');
		}

		$deleted = new DeleteSet();
		$this->transaction = new Transaction($this->clientId, $this->store, $this->integrator);
		$before = $this->store->states();
		$this->integrator->setLog($deleted);
		try
		{
			$changes($this->transaction);
		}
		finally
		{
			$this->integrator->setLog(null);
			$this->transaction = null;
		}

		return UpdateEncoder::encodeTransaction($this->store, $before, $deleted);
	}

	/**
	 * @throws CrdtException
	 */
	public function transaction(): Transaction
	{
		return $this->transaction ?? throw new CrdtException('The document is changed outside of a transaction');
	}

	/**
	 * The whole state as a V1 update. The waiting structures are not part of it.
	 */
	public function encodeState(): string
	{
		return UpdateEncoder::encodeState($this->store);
	}

	public function encodeStateVector(): string
	{
		return UpdateEncoder::encodeStateVector($this->store);
	}

	/**
	 * Where the clocks of the clients stand.
	 *
	 * @return array<int, int>
	 */
	public function states(): array
	{
		return $this->store->states();
	}

	/**
	 * The view of a type: an element, a text, or something the editor does not know.
	 *
	 * @internal
	 */
	public function viewOf(YType $type): XmlFragment|XmlText|ForeignNode
	{
		return match ($type->typeRef)
		{
			YType::ELEMENT => new XmlElement($this, $type),
			YType::XML_TEXT => new XmlText($this, $type),
			default => new ForeignNode('type'),
		};
	}

	private function apply(DecodedUpdate $update): void
	{
		foreach ($update->structs as $client => $structs)
		{
			$this->pending[$client] = isset($this->pending[$client])
				? self::mergeByClock($this->pending[$client], $structs)
				: $structs;
		}
		$work = array_keys($this->pending);

		// The linked structures form reference cycles; the collector would walk them again and again while they grow
		$collecting = gc_enabled();
		if ($collecting)
		{
			gc_disable();
		}
		try
		{
			$this->drain($work);
			$this->applyDeleteSet($update->deleteSet);
		}
		finally
		{
			if ($collecting)
			{
				gc_enable();
			}
		}
	}

	/**
	 * @param list<Struct> $left
	 * @param list<Struct> $right
	 * @return list<Struct>
	 */
	private static function mergeByClock(array $left, array $right): array
	{
		$merged = [];
		$i = 0;
		$j = 0;
		$countLeft = count($left);
		$countRight = count($right);
		MemoryGuard::need(($countLeft + $countRight) * MemoryGuard::ENTRY_BYTES);
		while ($i < $countLeft && $j < $countRight)
		{
			$merged[] = $left[$i]->clock <= $right[$j]->clock ? $left[$i++] : $right[$j++];
		}
		while ($i < $countLeft)
		{
			$merged[] = $left[$i++];
		}
		while ($j < $countRight)
		{
			$merged[] = $right[$j++];
		}

		return $merged;
	}

	/**
	 * Integrates what is ready. A client that waits for another one is put back when that one has moved on, so every
	 * structure is looked at a bounded number of times.
	 *
	 * @param list<int> $stack the clients to look at
	 */
	private function drain(array $stack): void
	{
		/** @var array<int, list<int>> $waiters clients that wait for the key */
		$waiters = [];
		/** @var array<int, int> $heads how many structures of a client are done */
		$heads = [];
		while ($stack !== [])
		{
			$client = array_pop($stack);
			if (!isset($this->pending[$client]))
			{
				continue;
			}

			$before = $this->store->state($client);
			$count = count($this->pending[$client]);
			$index = $heads[$client] ?? 0;
			while ($index < $count)
			{
				$struct = $this->pending[$client][$index];
				$state = $this->store->state($client);
				if ($struct->end() <= $state)
				{
					$index++;

					continue;
				}
				if ($struct->clock > $state)
				{
					break;
				}
				if ($struct->clock < $state)
				{
					$struct = self::cutKnownPrefix($struct, $state);
					$this->pending[$client][$index] = $struct;
				}
				$missing = $this->missingDependency($struct);
				if ($missing !== null)
				{
					$waiters[$missing][] = $client;

					break;
				}

				$this->integrator->integrate($struct);
				$index++;
			}
			$heads[$client] = $index;

			if ($this->store->state($client) > $before && isset($waiters[$client]))
			{
				foreach ($waiters[$client] as $waiter)
				{
					$stack[] = $waiter;
				}
				unset($waiters[$client]);
			}
		}

		foreach ($heads as $client => $index)
		{
			if ($index >= count($this->pending[$client]))
			{
				unset($this->pending[$client]);
			}
			elseif ($index > 0)
			{
				$this->pending[$client] = array_slice($this->pending[$client], $index);
			}
		}
	}

	/**
	 * @return int|null the client whose structures the item needs and does not have yet
	 */
	private function missingDependency(Struct $struct): ?int
	{
		if (!$struct instanceof Item)
		{
			return null;
		}

		if ($struct->originClient >= 0 && $struct->originClock >= $this->store->state($struct->originClient))
		{
			return $struct->originClient;
		}
		if ($struct->rightClient >= 0 && $struct->rightClock >= $this->store->state($struct->rightClient))
		{
			return $struct->rightClient;
		}
		if ($struct->parentClient >= 0 && $struct->parentClock >= $this->store->state($struct->parentClient))
		{
			return $struct->parentClient;
		}

		return null;
	}

	/**
	 * The rest of a structure whose first units the document already has: it goes after the last known unit.
	 */
	private static function cutKnownPrefix(Struct $struct, int $state): Struct
	{
		$known = $state - $struct->clock;
		if ($struct instanceof GcStruct)
		{
			return new GcStruct($struct->client, $state, $struct->length - $known);
		}
		if (!$struct instanceof Item)
		{
			throw new \LogicException('Unknown structure');
		}

		$rest = new Item($struct->client, $state, $struct->content->split($known));
		$rest->originClient = $struct->client;
		$rest->originClock = $state - 1;
		$rest->rightClient = $struct->rightClient;
		$rest->rightClock = $struct->rightClock;
		$rest->parentName = $struct->parentName;
		$rest->parentClient = $struct->parentClient;
		$rest->parentClock = $struct->parentClock;
		$rest->parentSub = $struct->parentSub;

		return $rest;
	}

	private function applyDeleteSet(DeleteSet $received): void
	{
		$all = new DeleteSet();
		if ($this->pendingDeleteSet !== null)
		{
			$all->merge($this->pendingDeleteSet);
		}
		$all->merge($received);

		$rest = new DeleteSet();
		foreach ($all->clients() as $client)
		{
			$state = $this->store->state($client);
			foreach ($all->rangesOf($client) as [$clock, $length])
			{
				$end = $clock + $length;
				if ($clock < $state)
				{
					$this->integrator->deleteRange($client, $clock, min($end, $state));
				}
				if ($end > $state)
				{
					$from = max($clock, $state);
					$rest->add($client, $from, $end - $from);
				}
			}
		}
		$this->pendingDeleteSet = $rest->isEmpty() ? null : $rest;
	}
}
