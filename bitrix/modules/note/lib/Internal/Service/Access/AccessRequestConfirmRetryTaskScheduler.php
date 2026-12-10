<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Access;

use Bitrix\Main\Result;

/**
 * Saves the obligation to repeat a moderator's answer to an access request whose result could not be
 * delivered at once. Kept as an interface for the same reason as {@see AccessRequestTaskScheduler}:
 * the Internal layer never hard-depends on the agent infrastructure. The implementation is resolved
 * through ServiceLocator by this interface name, see the module's .settings.php.
 */
interface AccessRequestConfirmRetryTaskScheduler
{
	/**
	 * Registers the retry for this answer, once.
	 */
	public function ensure(
		int $documentId,
		int $requesterId,
		string $requestId,
		int $recipientId,
		int $confirmedNotificationId,
	): Result;
}
