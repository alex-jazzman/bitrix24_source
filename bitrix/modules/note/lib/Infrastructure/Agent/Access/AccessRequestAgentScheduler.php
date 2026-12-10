<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Agent\Access;

use Bitrix\Main\Error;
use Bitrix\Main\Result;
use Bitrix\Note\Internal\Service\Access\AccessRequestTaskScheduler;

/**
 * The one way an access request hands a background pass over to b_agent: both passes register the
 * same way and differ only in which agent carries them, so the agent is what this is given.
 *
 * Which side of the request's life a scheduler stands on is the caller's business, not this class's:
 * the delivery is registered while the request is being opened and the cleanup while it is being
 * closed, both on the caller's connection and therefore inside the caller's transaction. Nothing
 * here commits and nothing here sends.
 */
final class AccessRequestAgentScheduler implements AccessRequestTaskScheduler
{
	/**
	 * @param class-string<AccessRequestGenerationAgent> $agentClass the pass this scheduler saves
	 */
	public function __construct(
		private readonly string $agentClass,
	)
	{
	}

	public function schedule(int $documentId, int $requesterId, string $requestId): Result
	{
		$result = new Result();

		try
		{
			$scheduled = ($this->agentClass)::schedule($documentId, $requesterId, $requestId);
		}
		catch (\Throwable $e)
		{
			return $result->addError(new Error($e->getMessage(), self::ERROR_NOT_SCHEDULED));
		}

		if (!$scheduled)
		{
			return $result->addError(new Error(
				'Unable to register ' . $this->agentClass . '.',
				self::ERROR_NOT_SCHEDULED,
			));
		}

		return $result;
	}
}
