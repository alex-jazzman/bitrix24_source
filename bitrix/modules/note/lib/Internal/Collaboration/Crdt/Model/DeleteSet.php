<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Model;

use Bitrix\Note\Internal\Collaboration\Crdt\Codec\ByteReader;
use Bitrix\Note\Internal\Collaboration\Crdt\Codec\ByteWriter;
use Bitrix\Note\Internal\Collaboration\Crdt\MalformedUpdateException;
use Bitrix\Note\Internal\Collaboration\Crdt\MemoryGuard;

/**
 * Deleted ranges of clocks per client. Ranges are added in any order; reading them back gives them sorted by
 * clock with the touching and overlapping ones merged.
 */
final class DeleteSet
{
	/** @var array<int, list<array{0: int, 1: int}>> */
	private array $ranges = [];

	private bool $normalized = true;

	public function add(int $client, int $clock, int $length): void
	{
		if ($length <= 0)
		{
			return;
		}
		MemoryGuard::beforeAppend(isset($this->ranges[$client]) ? count($this->ranges[$client]) : count($this->ranges));
		$this->ranges[$client][] = [$clock, $length];
		$this->normalized = false;
	}

	public function isEmpty(): bool
	{
		return $this->ranges === [];
	}

	public function merge(self $other): void
	{
		foreach ($other->ranges as $client => $list)
		{
			foreach ($list as [$clock, $length])
			{
				$this->add($client, $clock, $length);
			}
		}
	}

	/**
	 * @return list<int> in descending order, the order of the format
	 */
	public function clients(): array
	{
		$this->normalize();
		$clients = array_keys($this->ranges);
		rsort($clients);

		return $clients;
	}

	/**
	 * @return list<array{0: int, 1: int}> pairs of the first clock and the length
	 */
	public function rangesOf(int $client): array
	{
		$this->normalize();

		return $this->ranges[$client] ?? [];
	}

	public function write(ByteWriter $writer): void
	{
		$clients = $this->clients();
		$writer->writeUint(count($clients));
		foreach ($clients as $client)
		{
			$ranges = $this->ranges[$client];
			$writer->writeUint($client);
			$writer->writeUint(count($ranges));
			foreach ($ranges as [$clock, $length])
			{
				$writer->writeUint($clock);
				$writer->writeUint($length);
			}
		}
	}

	/**
	 * @throws MalformedUpdateException
	 */
	public static function read(ByteReader $reader): self
	{
		$set = new self();
		for ($clients = $reader->readCount(); $clients > 0; $clients--)
		{
			$client = $reader->readUint();
			for ($count = $reader->readCount(); $count > 0; $count--)
			{
				$clock = $reader->readUint();
				$length = $reader->readUint();
				if ($clock + $length > ByteReader::MAX_UINT)
				{
					throw new MalformedUpdateException('A deleted range is out of range');
				}
				$set->add($client, $clock, $length);
			}
		}

		return $set;
	}

	private function normalize(): void
	{
		if ($this->normalized)
		{
			return;
		}

		foreach ($this->ranges as $client => $list)
		{
			usort($list, static fn(array $a, array $b): int => $a[0] <=> $b[0]);
			$merged = [];
			$last = -1;
			foreach ($list as [$clock, $length])
			{
				if ($last >= 0 && $clock <= $merged[$last][0] + $merged[$last][1])
				{
					$end = max($merged[$last][0] + $merged[$last][1], $clock + $length);
					$merged[$last][1] = $end - $merged[$last][0];
				}
				else
				{
					MemoryGuard::beforeAppend(count($merged));
					$merged[] = [$clock, $length];
					$last++;
				}
			}
			$this->ranges[$client] = $merged;
		}
		$this->normalized = true;
	}
}
