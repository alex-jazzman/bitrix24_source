<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Controller\ActionFilter;

use Bitrix\Main\Application;
use Bitrix\Main\Config\Option;
use Bitrix\Main\Context;
use Bitrix\Main\Data\Storage\StorageInterface;
use Bitrix\Main\DI\ServiceLocator;
use Bitrix\Main\Diag\LoggerFactory;
use Bitrix\Main\Engine\ActionFilter\Base;
use Bitrix\Main\Error;
use Bitrix\Main\Event;
use Bitrix\Main\EventResult;
use Psr\Log\LoggerInterface;
use Psr\Log\NullLogger;

/**
 * Lets a user call an action no more than a number of times a minute: the count of the current minute is kept in
 * the shared storage by the user. The count is read and written under a lock of the database by the user, so that
 * requests at the same time do not read the same count; a request that does not get the lock in a second is refused
 * as one over the limit. A failure of the storage or of the database lets the request through - the limit guards the
 * portal from a flood, not the action from a single call.
 */
abstract class UserRateLimiter extends Base
{
	private const MODULE_ID = 'note';
	private const WINDOW_SECONDS = 60;
	private const STATE_TTL_SECONDS = 2 * self::WINDOW_SECONDS;
	private const HTTP_TOO_MANY_REQUESTS = 429;
	private const LOCK_TIMEOUT_SECONDS = 1;

	private readonly ?StorageInterface $storage;
	private readonly LoggerInterface $logger;
	private readonly \Closure $clock;

	public function __construct(
		?StorageInterface $storage = null,
		?LoggerInterface $logger = null,
		?\Closure $clock = null,
	)
	{
		parent::__construct();

		$this->storage = $storage;
		$this->logger = $logger
			?? (new LoggerFactory())->createById($this->getLoggerId(), [], false)
			?? new NullLogger()
		;
		$this->clock = $clock ?? static fn(): int => time();
	}

	public function onBeforeAction(Event $event): ?EventResult
	{
		$userId = $this->getUserId();
		if ($userId <= 0)
		{
			return null;
		}

		if ($this->consume($userId))
		{
			return null;
		}

		$this->addError($this->refuse());

		return new EventResult(EventResult::ERROR, null, null, $this);
	}

	/**
	 * The answer to a call over the limit: the status of the response and the error to put on it. Also for a call
	 * counted by {@see consume()} on the way of an action rather than by the filter.
	 */
	public function refuse(): Error
	{
		$this->setTooManyRequestsStatus();

		return new Error($this->getErrorMessage(), $this->getErrorCode());
	}

	/**
	 * Counts one more call of the user, if it is within the limit; also for a call that is no request of its own,
	 * such as a download made on the way of another action.
	 */
	public function consume(int $userId): bool
	{
		try
		{
			$limit = $this->getLimit();
			$isAllowed = $this->countRequestWithinLimit($userId, $limit);
		}
		catch (\Throwable $error)
		{
			$this->logger->warning($this->getLogSubject() . ' rate limiter failed open.', [
				'userId' => $userId,
				'exception' => $error::class,
			]);

			return true;
		}

		if (!$isAllowed)
		{
			$this->logger->warning($this->getLogSubject() . ' rate limit exceeded.', [
				'userId' => $userId,
				'limit' => $limit,
			]);
		}

		return $isAllowed;
	}

	protected function getUserId(): int
	{
		return (int)$this->getAction()?->getController()?->getCurrentUser()?->getId();
	}

	/** Requests a user may make a minute. */
	abstract protected function getLimit(): int;

	/** The key of a user's count in the storage is this and the user id. */
	abstract protected function getStorageKeyPrefix(): string;

	abstract protected function getErrorCode(): string;

	abstract protected function getErrorMessage(): string;

	abstract protected function getLoggerId(): string;

	/** What the log lines name the limit. */
	abstract protected function getLogSubject(): string;

	protected function getLimitOption(string $option, int $default): int
	{
		$limit = (int)Option::get(self::MODULE_ID, $option, (string)$default);

		return $limit > 0 ? $limit : $default;
	}

	/**
	 * Takes the lock of a user's count for as long as it is read and written. Both actions close the session before
	 * the limit, so no other lock of the connection is held: MySQL 5.6 lets a connection hold one. The import of an
	 * article counts its downloads while converting: its own lock is held by a session of its own.
	 */
	protected function lock(string $name): bool
	{
		return Application::getConnection()->lock($name, self::LOCK_TIMEOUT_SECONDS);
	}

	protected function unlock(string $name): void
	{
		Application::getConnection()->unlock($name);
	}

	protected function setTooManyRequestsStatus(): void
	{
		Context::getCurrent()?->getResponse()->setStatus(self::HTTP_TOO_MANY_REQUESTS);
	}

	private function countRequestWithinLimit(int $userId, int $limit): bool
	{
		$key = $this->getStorageKeyPrefix() . $userId;
		if (!$this->lock($key))
		{
			return false;
		}

		try
		{
			return $this->countWithinLimit($key, $limit);
		}
		finally
		{
			$this->unlock($key);
		}
	}

	private function countWithinLimit(string $key, int $limit): bool
	{
		$window = intdiv(($this->clock)(), self::WINDOW_SECONDS);
		$storage = $this->storage ?? ServiceLocator::getInstance()->get(StorageInterface::class);
		$stored = $storage->get($key, []);
		$count = is_array($stored) && (int)($stored['window'] ?? -1) === $window
			? max(0, (int)($stored['count'] ?? 0))
			: 0
		;
		if ($count >= $limit)
		{
			return false;
		}

		if (!$storage->set(
			$key,
			[
				'window' => $window,
				'count' => $count + 1,
			],
			self::STATE_TTL_SECONDS,
		))
		{
			throw new \RuntimeException('The rate limit state was not stored.');
		}

		return true;
	}
}
