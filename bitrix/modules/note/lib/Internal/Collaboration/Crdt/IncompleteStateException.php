<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt;

/**
 * The updates leave structures or deletions waiting for what has not come: the state is not complete and is not
 * written.
 */
final class IncompleteStateException extends CrdtException
{
	/**
	 * @param int $completeUpdates the length of the longest prefix of the journal after which nothing waits; zero
	 *     when there is none, so whether the state alone is complete has to be told by the caller's own input
	 */
	public function __construct(string $message, public readonly int $completeUpdates)
	{
		parent::__construct($message);
	}
}
