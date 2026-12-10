<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Access;

use Bitrix\Main\Result;

/**
 * Saves the obligation to run one background pass over one access request generation - the delivery
 * of its notifications, or their removal after it was closed. The obligation is kept nowhere of its
 * own: registering the agent IS the record.
 *
 * Kept as an interface so the Internal layer never hard-depends on the agent infrastructure, and so
 * that the one failure b_agent offers no way to produce - a registration that refuses - can be
 * shown at all: "a registration that fails takes the request row down with it" and "a close whose
 * cleanup cannot be saved deletes nothing" are claims about the coordinator, and this is the seam
 * they are proven through. The same seam the module already uses for the same reason
 * ({@see SubtreeWidenDeferralSink}, {@see \Bitrix\Note\Internal\Integration\Im\AccessRequestNotifier}).
 */
interface AccessRequestTaskScheduler
{
	public const ERROR_NOT_SCHEDULED = 'NOTE_ACCESS_REQUEST_TASK_NOT_SCHEDULED';

	/**
	 * Registers the pass over this generation, once. Runs on the caller's connection, hence inside
	 * the caller's transaction when there is one, so the obligation commits or rolls back with the
	 * step that owns it.
	 */
	public function schedule(int $documentId, int $requesterId, string $requestId): Result;
}
