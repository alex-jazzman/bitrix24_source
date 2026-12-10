<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Access;

use Bitrix\Note\Internal\Access\Service\CollectionAccessService;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Configuration;
use Bitrix\Note\Internal\Integration\Im\ImNotificationGateway;
use Bitrix\Note\Internal\Model\DocumentTable;

/**
 * Closes the access requests a committed ACL grant has actually answered, and drops the waits of
 * the requesters it answered, whether their request is still open or was refused long ago.
 *
 * A changed ACL row nominates candidates, it does not answer anybody by itself: a personal deny
 * outlives the group grant that covers it ({@see DocumentAccessService::reduceDocumentLevel()}),
 * and the `'*'` policy of a collection opens nothing for a person the collection denies by name
 * ({@see CollectionAccessService::getUserAccessSnapshot()}). So every candidate is asked for its
 * effective level once more, and only a level that reached {@see DocumentAccessService::LEVEL_VIEW}
 * closes the request. Closing one that is still refused would drop the row, revoke the moderator's
 * confirm notification and free the requester's wait while the article stays shut - with nothing
 * left to answer it but the daily TTL sweep.
 *
 * Nothing thrown here may escape. Both entry points run after the ACL commit and outside the
 * try/catch of their callers ({@see DocumentAccessService::replaceDocumentPermissions()},
 * {@see CollectionAccessService::replaceCollectionPermissions()}), so a throwable would report a
 * permission save that in fact succeeded as failed, and would close part of the requests and leave
 * the rest. Every step is therefore guarded on its own and a refusal goes to the event log.
 */
final class AccessRequestCloser
{
	private const AUDIT_TYPE_FAILURE = 'NOTE_ACCESS_REQUEST_CLOSE_ERROR';

	public function __construct(
		private readonly AccessRequestService $requestService = new AccessRequestService(),
		private readonly AccessRequestLifecycleCoordinator $lifecycle = new AccessRequestLifecycleCoordinator(),
		private readonly ImNotificationGateway $notificationGateway = new ImNotificationGateway(),
	)
	{
	}

	/**
	 * The open requests and the armed waits come first and the granted subjects are expanded only if
	 * there are any: a document usually carries a handful of both while one grant to a department
	 * covers thousands of users, and this runs synchronously inside the permission-save hit. Walking
	 * the audience instead would cost a DELETE and a SELECT per granted user
	 * ({@see DocumentAccessService::MAX_PERSONAL_RECIPIENTS} of them) to answer a couple of rows.
	 *
	 * The waits are read on their own because they outlive the request: a refused requester has no
	 * open request left but still waits, and a grant of view answers them all the same.
	 *
	 * The audience is a pre-filter and not the verdict: it says whose request or wait this save could
	 * have answered, and {@see answerSatisfied()} then asks the ACL whether it did.
	 *
	 * @param string[] $grantedSubjectCodes
	 * @param int $collectionId the document's collection, when the caller already holds it; 0 reads it
	 */
	public function closeGrantedOnDocument(
		int $documentId,
		array $grantedSubjectCodes,
		int $collectionId = 0,
	): void
	{
		// Switched off, a grant answers nobody: the requests and the waits stay for when the flag is back.
		if (!Configuration::isAccessRequestEnabled())
		{
			return;
		}

		if ($documentId <= 0 || $grantedSubjectCodes === [])
		{
			return;
		}

		try
		{
			$requests = $this->requestService->findOpenByDocuments([$documentId]);
			$waits = $this->lifecycle->findRateLimitedOnDocument($documentId);
			if ($requests === [] && $waits === [])
			{
				return;
			}

			$grantedUserIds = self::resolveAudience($grantedSubjectCodes);
			$requests = self::filterByAudience($requests, $grantedUserIds);
			$waits = self::filterByAudience($waits, $grantedUserIds);
			if ($collectionId <= 0)
			{
				$collectionId = self::resolveCollectionId($documentId);
			}
		}
		catch (\Throwable $e)
		{
			self::logFailure(
				$documentId,
				0,
				'the open requests and waits of the granted document were not read - ' . $e->getMessage(),
			);

			return;
		}

		$this->answerSatisfied($requests, $waits, $collectionId);
	}

	/** @param string[] $grantedSubjectCodes */
	public function closeGrantedOnCollection(
		int $collectionId,
		array $grantedSubjectCodes,
		bool $policyOpenedView,
	): void
	{
		// Switched off, a grant answers nobody: the requests and the waits stay for when the flag is back.
		if (!Configuration::isAccessRequestEnabled())
		{
			return;
		}

		if ($collectionId <= 0 || (!$policyOpenedView && $grantedSubjectCodes === []))
		{
			return;
		}

		try
		{
			$requests = $this->requestService->findOpenByCollection($collectionId);
			$waits = $this->lifecycle->findRateLimitedOnCollection($collectionId);
			if ($requests === [] && $waits === [])
			{
				return;
			}

			// A policy that opened view applies to everyone the collection does not name, so the
			// audience narrows nothing and every open request and every wait becomes a candidate.
			if (!$policyOpenedView)
			{
				$grantedUserIds = self::resolveAudience($grantedSubjectCodes);
				$requests = self::filterByAudience($requests, $grantedUserIds);
				$waits = self::filterByAudience($waits, $grantedUserIds);
			}
		}
		catch (\Throwable $e)
		{
			self::logFailure(
				0,
				0,
				'the open requests and waits of granted collection ' . $collectionId . ' were not read - '
					. $e->getMessage(),
			);

			return;
		}

		$this->answerSatisfied($requests, $waits, $collectionId);
	}

	/**
	 * The people the changed subjects expand to, as a set.
	 *
	 * @param string[] $grantedSubjectCodes
	 * @return array<int, true>
	 */
	private static function resolveAudience(array $grantedSubjectCodes): array
	{
		return array_fill_keys(DocumentAccessService::resolveSubjectUserIds($grantedSubjectCodes), true);
	}

	/**
	 * Keeps the rows - open requests or waits - of the people the changed subjects expand to.
	 *
	 * @template T of array{DOCUMENT_ID: int, USER_ID: int}
	 * @param array<int, T> $rows
	 * @param array<int, true> $grantedUserIds
	 * @return array<int, T>
	 */
	private static function filterByAudience(array $rows, array $grantedUserIds): array
	{
		$kept = [];
		foreach ($rows as $row)
		{
			if (isset($grantedUserIds[$row['USER_ID']]))
			{
				$kept[] = $row;
			}
		}

		return $kept;
	}

	/**
	 * Answers the candidates whose requester can now read the article, and only those: their wait is
	 * dropped and their open request, if any, is closed. A pair that holds both a request and a wait
	 * is asked about and reset once. The waits go in one statement per document, the way one save
	 * answers a whole audience.
	 *
	 * @param array<int, array{DOCUMENT_ID: int, USER_ID: int, REQUEST_ID: string}> $requests
	 * @param array<int, array{DOCUMENT_ID: int, USER_ID: int}> $waits
	 */
	private function answerSatisfied(array $requests, array $waits, int $collectionId): void
	{
		$pairs = [];
		foreach ([...$requests, ...$waits] as $row)
		{
			$pairs[$row['DOCUMENT_ID'] . ':' . $row['USER_ID']] ??= [
				'DOCUMENT_ID' => $row['DOCUMENT_ID'],
				'USER_ID' => $row['USER_ID'],
			];
		}

		$satisfied = [];
		foreach ($pairs as $key => $pair)
		{
			try
			{
				if (self::hasEffectiveView($pair['DOCUMENT_ID'], $collectionId, $pair['USER_ID']))
				{
					$satisfied[$key] = $pair;
				}
			}
			catch (\Throwable $e)
			{
				self::logFailure(
					$pair['DOCUMENT_ID'],
					$pair['USER_ID'],
					'the effective level after the grant was not read - ' . $e->getMessage(),
				);
			}
		}

		if ($satisfied === [])
		{
			return;
		}

		$this->resetRateLimits($satisfied);

		foreach ($requests as $request)
		{
			if (isset($satisfied[$request['DOCUMENT_ID'] . ':' . $request['USER_ID']]))
			{
				$this->closeRequest($request);
			}
		}
	}

	/**
	 * Whether the grant really reached this person: the same effective level the request was refused
	 * on when it was opened ({@see AccessRequestLifecycleCoordinator::createAndSchedule()}).
	 */
	private static function hasEffectiveView(int $documentId, int $collectionId, int $userId): bool
	{
		return DocumentAccessService::getEffectiveLevel(
			$documentId,
			$collectionId,
			$userId,
			CollectionAccessService::buildUserAccessCodes($userId),
		) >= DocumentAccessService::LEVEL_VIEW;
	}

	/**
	 * @param array<array-key, array{DOCUMENT_ID: int, USER_ID: int}> $pairs
	 */
	private function resetRateLimits(array $pairs): void
	{
		$requesterIdsByDocument = [];
		foreach ($pairs as $pair)
		{
			$requesterIdsByDocument[$pair['DOCUMENT_ID']][] = $pair['USER_ID'];
		}

		foreach ($requesterIdsByDocument as $documentId => $requesterIds)
		{
			try
			{
				$this->lifecycle->resetRateLimits((int)$documentId, $requesterIds);
			}
			catch (\Throwable $e)
			{
				self::logFailure(
					(int)$documentId,
					0,
					'the wait of the answered requesters was not dropped - ' . $e->getMessage(),
				);
			}
		}
	}

	/**
	 * @param array{DOCUMENT_ID: int, USER_ID: int, REQUEST_ID: string} $request
	 */
	private function closeRequest(array $request): void
	{
		try
		{
			$result = $this->lifecycle->close(
				$request['DOCUMENT_ID'],
				$request['USER_ID'],
				$request['REQUEST_ID'],
			);
		}
		catch (\Throwable $e)
		{
			self::logFailure(
				$request['DOCUMENT_ID'],
				$request['USER_ID'],
				'the answered request ' . $request['REQUEST_ID'] . ' was not closed - ' . $e->getMessage(),
			);

			return;
		}

		if (!$result->isSuccess() || !($result->getData()['closed'] ?? false))
		{
			return;
		}

		try
		{
			$this->notificationGateway->dropAccessRequestNotifications(
				$request['DOCUMENT_ID'],
				$request['USER_ID'],
				$request['REQUEST_ID'],
			);
			// The requester hears the same answer a moderator's button would have given them; without
			// it the only sign of the grant is the article quietly opening on the next visit.
			$this->notificationGateway->notifyRequester(
				$request['USER_ID'],
				$request['DOCUMENT_ID'],
				$request['REQUEST_ID'],
				'granted',
			);
		}
		catch (\Throwable $e)
		{
			self::logFailure(
				$request['DOCUMENT_ID'],
				$request['USER_ID'],
				'post-commit notifications of answered request ' . $request['REQUEST_ID']
					. ' failed - ' . $e->getMessage(),
			);
		}
	}

	private static function resolveCollectionId(int $documentId): int
	{
		$row = DocumentTable::query()
			->setSelect(['COLLECTION_ID'])
			->where('ID', $documentId)
			->setLimit(1)
			->fetch()
		;

		return $row === false ? 0 : (int)$row['COLLECTION_ID'];
	}

	private static function logFailure(int $documentId, int $requesterId, string $message): void
	{
		\CEventLog::Add([
			'SEVERITY' => \CEventLog::SEVERITY_ERROR,
			'AUDIT_TYPE_ID' => self::AUDIT_TYPE_FAILURE,
			'MODULE_ID' => 'note',
			'DESCRIPTION' => self::class . ': document ' . $documentId
				. ', requester ' . $requesterId
				. ' - ' . $message,
		]);
	}
}
