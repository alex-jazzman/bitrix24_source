<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Model;

/**
 * A run of consecutive clocks of one client.
 */
abstract class Struct
{
	public function __construct(
		public int $client,
		public int $clock,
		public int $length,
	)
	{
	}

	public function end(): int
	{
		return $this->clock + $this->length;
	}
}
