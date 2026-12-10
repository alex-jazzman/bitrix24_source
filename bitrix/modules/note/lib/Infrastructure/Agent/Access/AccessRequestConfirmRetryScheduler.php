<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Agent\Access;

use Bitrix\Main\Error;
use Bitrix\Main\Result;
use Bitrix\Note\Internal\Service\Access\AccessRequestConfirmRetryTaskScheduler;

final class AccessRequestConfirmRetryScheduler implements AccessRequestConfirmRetryTaskScheduler
{
	public function ensure(
		int $documentId,
		int $requesterId,
		string $requestId,
		int $recipientId,
		int $confirmedNotificationId,
	): Result
	{
		$result = new Result();

		try
		{
			$scheduled = AccessRequestConfirmRetryAgent::schedule(
				$documentId,
				$requesterId,
				$requestId,
				$recipientId,
				$confirmedNotificationId,
			);
		}
		catch (\Throwable $e)
		{
			return $result->addError(new Error($e->getMessage(), 'NOTE_ACCESS_REQUEST_CONFIRM_RETRY_NOT_SCHEDULED'));
		}

		return $scheduled
			? $result
			: $result->addError(new Error('Unable to register access request confirmation retry.', 'NOTE_ACCESS_REQUEST_CONFIRM_RETRY_NOT_SCHEDULED'))
		;
	}
}
