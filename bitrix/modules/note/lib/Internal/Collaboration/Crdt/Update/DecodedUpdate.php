<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Update;

use Bitrix\Note\Internal\Collaboration\Crdt\Model\DeleteSet;
use Bitrix\Note\Internal\Collaboration\Crdt\Model\Struct;

/**
 * An update taken apart: for every client the structures it carries in the order of their clocks (a gap that the
 * update itself marks as skipped is not represented: the clocks of the structures tell where it is) and the
 * deleted ranges.
 */
final class DecodedUpdate
{
	/**
	 * @param array<int, list<Struct>> $structs
	 */
	public function __construct(
		public readonly array $structs,
		public readonly DeleteSet $deleteSet,
	)
	{
	}
}
