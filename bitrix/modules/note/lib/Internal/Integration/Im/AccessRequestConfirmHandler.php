<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Integration\Im;

use Bitrix\Main\Application;
use Bitrix\Main\DB\TransactionException;
use Bitrix\Main\DI\ServiceLocator;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Result;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Configuration;
use Bitrix\Note\Internal\Model\DocumentTable;
use Bitrix\Note\Internal\Model\RecycleBinTable;
use Bitrix\Note\Internal\Service\Access\AccessRequestConfirmRetryTaskScheduler;
use Bitrix\Note\Internal\Service\Access\AccessRequestLifecycleCoordinator;
use Bitrix\Note\Internal\Service\Access\AccessRequestRecipientResolver;
use Bitrix\Note\Internal\Service\Collaboration\PushNotificationService;
use Bitrix\Note\Internal\Service\License\LicenseService;

final class AccessRequestConfirmHandler
{
	private const REQUEST_ID_PATTERN = '/^[0-9a-f]{32}$/D';
	private const NOTIFY_TYPE_CONFIRM = 1;

	/** @var array{documentId: int, requesterId: int, requestId: string, outcome: string}|null */
	private ?array $postCommitResult = null;

	public function __construct(
		private readonly PushNotificationService $pushService = new PushNotificationService(),
		private readonly LicenseService $licenseService = new LicenseService(),
		private readonly ?AccessRequestConfirmRetryTaskScheduler $retryScheduler = null,
	)
	{
	}

	/**
	 * The event im raises for EVERY confirm notification of the portal, whatever module it belongs
	 * to, with whatever the answer and the message row happen to carry: NOTIFY_MODULE is nullable in
	 * b_im_message and the answer comes straight from $_POST['NOTIFY_VALUE'], so an array or a
	 * missing parameter reaches this handler as readily as 'Y'. Declared types would turn that into
	 * a TypeError raised before the body runs, and the raise happens inside im's loop over the whole
	 * handler list - so an answer to somebody else's notification would break on note's typo of a
	 * signature. Hence nothing is declared here and everything is checked in {@see parseAddress()}.
	 *
	 * The try/catch is that same boundary seen from the other side: a failure of ours may cost the
	 * answer its text, never the portal its confirm notifications. Returning null is what a
	 * notification of another module already gets - im then falls back to the button's own title.
	 */
	public static function onBeforeConfirmNotify(mixed $module, mixed $tag, mixed $value, mixed $fields): ?string
	{
		return (new self())->answer($module, $tag, $value, $fields);
	}

	/**
	 * {@see onBeforeConfirmNotify()} on an instance, for a caller that brings its own pull transport.
	 */
	public function answer(mixed $module, mixed $tag, mixed $value, mixed $fields): ?string
	{
		try
		{
			return $this->handle($module, $tag, $value, $fields);
		}
		catch (\Throwable $exception)
		{
			self::logFailure(0, 0, '', 'confirm answer handling failed: ' . $exception->getMessage());

			return null;
		}
	}

	private function handle(mixed $module, mixed $tag, mixed $value, mixed $fields): ?string
	{
		$address = self::parseAddress($module, $tag, $value, $fields);
		if ($address === null)
		{
			return null;
		}

		// A button left over from a notification sent while the scenario was on, or one pressed while
		// the module is closed by its tariff or tool switch - the gate of the module's controller
		// filter, which im does not pass through: it is answered, and nothing behind it runs - no
		// close, no grant, no retry, no notification, no event.
		if (!Configuration::isAccessRequestEnabled() || $this->licenseService->isAccessBlocked())
		{
			return $this->message('NOTE_ACCESS_REQUEST_RESULT_SCENARIO_UNAVAILABLE');
		}

		[$documentId, $requesterId, $requestId, $recipientId, $notificationId, $actorId, $answer] = $address;
		if ($actorId !== $recipientId)
		{
			return $this->message('NOTE_ACCESS_REQUEST_RESULT_NO_RIGHTS');
		}

		return $this->handleManaged(
			$documentId,
			$requesterId,
			$requestId,
			$recipientId,
			$notificationId,
			$actorId,
			$answer,
		);
	}

	private function handleManaged(
		int $documentId,
		int $requesterId,
		string $requestId,
		int $recipientId,
		int $notificationId,
		int $actorId,
		string $value,
	): string
	{
		if ($this->documentIsLive($documentId) && !$this->actorCanGrant($actorId, $documentId))
		{
			return $this->message('NOTE_ACCESS_REQUEST_RESULT_NO_RIGHTS');
		}

		$coordinator = new AccessRequestLifecycleCoordinator(pushService: $this->pushService);
		if (!$coordinator->lockRequester($requesterId))
		{
			$this->ensureRetry($documentId, $requesterId, $requestId, $recipientId, $notificationId);

			return $this->message('NOTE_ACCESS_REQUEST_RESULT_RETRY_LATER');
		}

		try
		{
			$message = $this->handleManagedWithRequesterLock(
				$documentId,
				$requesterId,
				$requestId,
				$recipientId,
				$notificationId,
				$actorId,
				$value,
				$coordinator,
			);
		}
		finally
		{
			$coordinator->unlockRequester($requesterId);
		}

		if ($this->postCommitResult !== null)
		{
			$postCommitResult = $this->postCommitResult;
			$this->postCommitResult = null;
			if ($postCommitResult['outcome'] === 'granted')
			{
				$this->resetRateLimit(
					$coordinator,
					$postCommitResult['documentId'],
					$postCommitResult['requesterId'],
					$postCommitResult['requestId'],
				);
			}
			$this->dropNotifications(
				$postCommitResult['documentId'],
				$postCommitResult['requesterId'],
				$postCommitResult['requestId'],
			);
			$this->notifyRequester(
				$postCommitResult['requesterId'],
				$postCommitResult['documentId'],
				$postCommitResult['requestId'],
				$postCommitResult['outcome'],
			);
			// Declined, failed or obsolete: the request is closed and nothing was granted, so the
			// requester's open screen is told to ask again (AC-019). A grant is announced by the access
			// cascade the grant itself sends.
			if ($postCommitResult['outcome'] !== 'granted')
			{
				$coordinator->announceClosedWithoutGrant(
					$postCommitResult['documentId'],
					$postCommitResult['requesterId'],
				);
			}
		}

		return $message;
	}

	private function handleManagedWithRequesterLock(
		int $documentId,
		int $requesterId,
		string $requestId,
		int $recipientId,
		int $notificationId,
		int $actorId,
		string $value,
		AccessRequestLifecycleCoordinator $coordinator,
	): string
	{
		$connection = Application::getConnection();
		$transactionStarted = false;
		$outcome = 'obsolete';

		try
		{
			$connection->startTransaction();
			$transactionStarted = true;
			$document = $connection->query(
				'SELECT ID, COLLECTION_ID, IS_ARCHIVED FROM b_note_document'
				. ' WHERE ID = ' . $documentId . ' FOR UPDATE',
			)->fetch();
			$isLive = $document !== false && $document['IS_ARCHIVED'] !== 'Y';
			if ($isLive)
			{
				$collectionId = (int)$document['COLLECTION_ID'];
				$collection = $connection->query(
					'SELECT ID FROM b_note_collection WHERE ID = ' . $collectionId . ' FOR UPDATE',
				)->fetch();
				$isLive = $collection !== false && RecycleBinTable::query()
					->setSelect(['ID'])
					->where('DOCUMENT_ID', $documentId)
					->setLimit(1)
					->fetch() === false
				;
			}

			if (
				$isLive
				&& !(new AccessRequestRecipientResolver())->canGrantFromMaterializedCodes($actorId, $documentId)
			)
			{
				$transactionStarted = false;
				$connection->commitTransaction();

				return $this->message('NOTE_ACCESS_REQUEST_RESULT_NO_RIGHTS');
			}
			if (!$coordinator->isGenerationOpen($documentId, $requesterId, $requestId))
			{
				$transactionStarted = false;
				$connection->commitTransaction();

				return $this->message('NOTE_ACCESS_REQUEST_RESULT_ALREADY_HANDLED');
			}

			$close = $coordinator->closeHoldingDocumentLock($documentId, $requesterId, $requestId);
			if (!$close->isSuccess())
			{
				$transactionStarted = false;
				$connection->rollbackTransaction();
				$this->ensureRetry($documentId, $requesterId, $requestId, $recipientId, $notificationId);

				return $this->message('NOTE_ACCESS_REQUEST_RESULT_RETRY_LATER');
			}
			if (!($close->getData()['closed'] ?? false))
			{
				$transactionStarted = false;
				$connection->commitTransaction();

				return $this->message('NOTE_ACCESS_REQUEST_RESULT_ALREADY_HANDLED');
			}

			$transactionStarted = false;
			$connection->commitTransaction();
		}
		catch (\Throwable $exception)
		{
			if ($transactionStarted)
			{
				$connection->rollbackTransaction();
			}
			self::logFailure($documentId, $requesterId, $requestId, $exception->getMessage());
			$this->ensureRetry($documentId, $requesterId, $requestId, $recipientId, $notificationId);

			return $this->message('NOTE_ACCESS_REQUEST_RESULT_RETRY_LATER');
		}

		$outcome = $isLive ? 'declined' : 'obsolete';
		if ($isLive && $value === 'Y')
		{
			try
			{
				$outcome = $this->grantAccess($documentId, $requesterId, $requestId, $actorId);
			}
			catch (\Throwable $exception)
			{
				self::logFailure($documentId, $requesterId, $requestId, $exception->getMessage());
				$outcome = 'failed';
			}

			if ($outcome === 'unauthorized')
			{
				self::logFailure(
					$documentId,
					$requesterId,
					$requestId,
					'the grantor lost access after the request was closed',
				);
				$outcome = 'failed';
			}
		}

		$this->postCommitResult = [
			'documentId' => $documentId,
			'requesterId' => $requesterId,
			'requestId' => $requestId,
			'outcome' => $outcome,
		];

		return $this->message(match ($outcome) {
			'granted' => 'NOTE_ACCESS_REQUEST_RESULT_GRANTED',
			'declined' => 'NOTE_ACCESS_REQUEST_RESULT_DECLINED',
			'failed' => 'NOTE_ACCESS_REQUEST_RESULT_GRANT_FAILED',
			default => 'NOTE_ACCESS_REQUEST_RESULT_OBSOLETE',
		});
	}

	/**
	 * The single place the event's arguments are checked, and the only thing standing between the
	 * raw call and every typed signature below it. Each argument is first required to be of the type
	 * it is about to be read as, and only then to spell out the address of a notification of this
	 * module - anything else is not ours and answers null.
	 *
	 * @return array{int, int, string, int, int, int, string}|null
	 */
	private static function parseAddress(mixed $module, mixed $tag, mixed $value, mixed $fields): ?array
	{
		if (!is_string($module) || !is_string($tag) || !is_string($value) || !is_array($fields))
		{
			return null;
		}

		$parts = explode('|', $tag);
		if (
			$module !== 'note'
			|| $value !== 'Y' && $value !== 'N'
			|| count($parts) !== 6
			|| $parts[0] !== 'NOTE'
			|| $parts[1] !== 'ACCESS_REQUEST'
			|| !self::isPositiveDecimal($parts[2])
			|| !self::isPositiveDecimal($parts[3])
			|| preg_match(self::REQUEST_ID_PATTERN, $parts[4]) !== 1
			|| !self::isPositiveDecimal($parts[5])
			|| (string)($fields['NOTIFY_MODULE'] ?? '') !== 'note'
			|| (string)($fields['NOTIFY_TAG'] ?? '') !== $tag
			|| (int)($fields['NOTIFY_TYPE'] ?? 0) !== self::NOTIFY_TYPE_CONFIRM
			|| (int)($fields['ID'] ?? 0) <= 0
			|| (int)($fields['RELATION_USER_ID'] ?? 0) <= 0
		)
		{
			return null;
		}

		return [
			(int)$parts[2],
			(int)$parts[3],
			$parts[4],
			(int)$parts[5],
			(int)$fields['ID'],
			(int)$fields['RELATION_USER_ID'],
			$value,
		];
	}

	private static function isPositiveDecimal(string $value): bool
	{
		return preg_match('/^[1-9][0-9]*$/D', $value) === 1;
	}

	private function documentIsLive(int $documentId): bool
	{
		$document = DocumentTable::query()->setSelect(['ID', 'IS_ARCHIVED'])->where('ID', $documentId)->fetch();
		if ($document === false || $document['IS_ARCHIVED'] === 'Y')
		{
			return false;
		}

		return RecycleBinTable::query()
			->setSelect(['ID'])
			->where('DOCUMENT_ID', $documentId)
			->setLimit(1)
			->fetch() === false
		;
	}

	private function actorCanGrant(int $actorId, int $documentId): bool
	{
		return (new AccessRequestRecipientResolver())->canGrant($actorId, $documentId);
	}

	private function grantAccess(int $documentId, int $requesterId, string $requestId, int $actorId): string
	{
		try
		{
			$result = DocumentAccessService::grantUserLevel(
				$documentId,
				$requesterId,
				DocumentAccessService::LEVEL_VIEW,
				$actorId,
				$this->pushService,
			);
		}
		catch (TransactionException $exception)
		{
			if ($exception->getMessage() !== 'Nested rollbacks are unsupported.')
			{
				throw $exception;
			}

			self::logFailure($documentId, $requesterId, $requestId, $exception->getMessage());

			return 'failed';
		}
		if ($result->isSuccess())
		{
			return 'granted';
		}

		foreach ($result->getErrors() as $error)
		{
			if ($error->getCode() === 'NOTE_ACCESS_REQUEST_OBSOLETE')
			{
				return 'obsolete';
			}
			if ($error->getCode() === DocumentAccessService::ERROR_ACCESS_REQUEST_NO_RIGHTS)
			{
				return 'unauthorized';
			}
		}

		self::logFailure($documentId, $requesterId, $requestId, self::errorSummary($result));

		return 'failed';
	}

	/**
	 * RATE-01: the grant answered the requester, so the wait of the pair goes, as it does after a
	 * save of the permission screen. It runs once the grant is committed and outside the requester's
	 * lock; a failure of its own is written down and never changes the answer of whoever pressed the
	 * button. What it leaves behind is not lost: the requester now has view, and their next request
	 * is answered ALREADY_HAS_ACCESS, which drops the wait again.
	 */
	private function resetRateLimit(
		AccessRequestLifecycleCoordinator $coordinator,
		int $documentId,
		int $requesterId,
		string $requestId,
	): void
	{
		try
		{
			$coordinator->resetRateLimit($documentId, $requesterId);
		}
		catch (\Throwable $e)
		{
			self::logFailure($documentId, $requesterId, $requestId, 'rate limit reset failed: ' . $e->getMessage());
		}
	}

	private function dropNotifications(int $documentId, int $requesterId, string $requestId): void
	{
		try
		{
			$result = (new ImNotificationGateway())->dropAccessRequestNotifications($documentId, $requesterId, $requestId);
			if (!$result->isSuccess())
			{
				self::logFailure($documentId, $requesterId, $requestId, 'notification removal failed: ' . self::errorSummary($result));
			}
		}
		catch (\Throwable $e)
		{
			self::logFailure($documentId, $requesterId, $requestId, 'notification removal failed: ' . $e->getMessage());
		}
	}

	private function notifyRequester(int $requesterId, int $documentId, string $requestId, string $outcome): void
	{
		try
		{
			$result = (new ImNotificationGateway())->notifyRequester($requesterId, $documentId, $requestId, $outcome);
			if (!$result->isSuccess())
			{
				self::logFailure($documentId, $requesterId, $requestId, 'result notification failed: ' . self::errorSummary($result));
			}
		}
		catch (\Throwable $e)
		{
			self::logFailure($documentId, $requesterId, $requestId, 'result notification failed: ' . $e->getMessage());
		}
	}

	private function ensureRetry(int $documentId, int $requesterId, string $requestId, int $recipientId, int $notificationId): void
	{
		$retryScheduler = $this->retryScheduler
			?? ServiceLocator::getInstance()->get(AccessRequestConfirmRetryTaskScheduler::class);
		$scheduled = $retryScheduler
			->ensure($documentId, $requesterId, $requestId, $recipientId, $notificationId)
			->isSuccess()
		;
		if (!$scheduled)
		{
			self::logFailure($documentId, $requesterId, $requestId, 'confirm retry was not registered');
		}
	}

	private function message(string $key): string
	{
		return (string)Loc::getMessage($key);
	}

	private static function logFailure(int $documentId, int $requesterId, string $requestId, string $message): void
	{
		\CEventLog::Add([
			'SEVERITY' => \CEventLog::SEVERITY_ERROR,
			'AUDIT_TYPE_ID' => 'NOTE_ACCESS_REQUEST_CONFIRM_ERROR',
			'MODULE_ID' => 'note',
			'DESCRIPTION' => self::class . ': document ' . $documentId . ', requester ' . $requesterId
				. ', request ' . $requestId . ' - ' . $message,
		]);
	}

	private static function errorSummary(Result $result): string
	{
		return implode('; ', array_map(static fn($error): string => $error->getMessage(), $result->getErrors()));
	}
}
