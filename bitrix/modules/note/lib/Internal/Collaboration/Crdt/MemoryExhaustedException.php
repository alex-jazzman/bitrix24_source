<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt;

/**
 * The document, or the work on it, needs more memory than the process has left ({@see MemoryGuard}).
 */
final class MemoryExhaustedException extends CrdtException
{
	/**
	 * @param int $ceiling the memory of the process the work was stopped over, in bytes
	 */
	public function __construct(public readonly int $ceiling)
	{
		parent::__construct('The document takes more memory than the process has: ' . $ceiling);
	}
}
