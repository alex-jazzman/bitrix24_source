<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Access;

use Bitrix\Main\UserAccessTable;
use Bitrix\Main\UserTable;
use Bitrix\Note\Internal\Access\AccessController;
use Bitrix\Note\Internal\Access\ActionDictionary;
use Bitrix\Note\Internal\Access\Service\CollectionAccessService;
use Bitrix\Note\Internal\Access\Service\CollectionAccessWalk;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Model\DocumentTable;

/**
 * Who may grant access to a document: the audience of the request notification, and the right of
 * whoever presses the button on it. One class answers both, so the person who is asked is the
 * person who is then allowed to answer.
 *
 * A grantor is an active, real user whose EFFECTIVE level on the collection is moderate. The two
 * halves of that are not the same thing and the order matters. Candidates come from the explicit
 * moderate rows of the collection ACL - a row names a subject, and expanding it says who might be
 * a moderator. Whether they are is decided afterwards by the whole ACL: another row of theirs can
 * deny them (a matched explicit `none` closes the collection whatever else grants it), and the
 * `'*'` policy can carry them. So `'*' = moderate` weighs on the level of everyone, yet never
 * produces a candidate of its own - a knowledge base open to the whole company would otherwise
 * address its request to the whole company.
 *
 * Being an administrator is not a level. An administrator holding moderate by ACL takes part like
 * anyone else, and one who does not is not a grantor here - which is why the effective level comes
 * from {@see CollectionAccessService::getUsersAccessSnapshots()}, the batch path without the admin
 * shortcut, and never from a current-user check.
 *
 * The audience is capped at {@see DocumentAccessService::MAX_PERSONAL_RECIPIENTS} candidates,
 * counted before activity and level are looked at. A candidate the filters drop is not replaced
 * from beyond the cap and the next one is never looked for: both methods read the same bounded set,
 * so "is anyone there" and "who is there" cannot disagree. This runs on the refusal path only, so a
 * plain read of an article never pays it.
 */
class AccessRequestRecipientResolver
{
	/**
	 * The users to notify about the request, ascending.
	 *
	 * Empty means the scenario is unavailable, not that something went wrong: there is no fallback
	 * to portal administrators, and a request with no one to answer it is not opened.
	 *
	 * @param bool $reportTruncation whether a full candidate set is worth writing down. The audience
	 *             is the same either way; what changes is the log, and the delivery walks it again on
	 *             every tick - so the pass says yes on the tick that starts it and no afterwards.
	 * @return int[]
	 */
	public function resolve(int $documentId, int $requesterId, bool $reportTruncation = true): array
	{
		$recipients = [];
		foreach ($this->eligibleBatches($documentId, $requesterId, $reportTruncation) as $batch)
		{
			$recipients = array_merge($recipients, $batch);
		}

		// Candidates are collected ascending and chunking keeps that order, so this is already sorted.
		return $recipients;
	}

	/**
	 * Whether {@see resolve()} would find anyone, stopping at the first batch that holds someone.
	 * It reads the same bounded candidate set and does not look past the cap, so on unchanged data
	 * this is exactly `resolve() !== []` - the caller may ask the cheap question and act on it.
	 */
	public function hasAnyRecipient(int $documentId, int $requesterId): bool
	{
		foreach ($this->eligibleBatches($documentId, $requesterId, reportTruncation: false) as $batch)
		{
			if ($batch !== [])
			{
				return true;
			}
		}

		return false;
	}

	/**
	 * Whether this user may grant access to this document, asked again at the moment they answer:
	 * the notification was addressed while they still held moderate, and rights and accounts move.
	 *
	 * Neither the fan-out cap nor the exclusion of the requester applies here. Those shape who is
	 * asked; this is about the right of the one who answered, and someone beyond the cap who holds
	 * moderate may still act. The recalculation budget of a walk does not apply either: this reads
	 * one user, the way the point check does, and whoever answers is weighed by fresh codes.
	 *
	 * The answer comes from im and passes none of the module's controller filters, so the global
	 * `note_access` right is asked here too: moderate on a base without it grants nothing.
	 */
	public function canGrant(int $userId, int $documentId): bool
	{
		if ($userId <= 0 || !$this->hasModuleAccess($userId))
		{
			return false;
		}

		$collectionId = $this->resolveCollectionId($documentId);
		if ($collectionId <= 0)
		{
			return false;
		}

		if ($this->filterActiveRealUsers([$userId]) === [])
		{
			return false;
		}

		$snapshots = CollectionAccessService::getUsersAccessSnapshots(
			$collectionId,
			[$userId],
			new CollectionAccessWalk(),
			freshUserAccessCodes: true,
		);

		return (int)($snapshots[$userId]['effective'] ?? CollectionAccessService::LEVEL_NONE)
			>= CollectionAccessService::LEVEL_MODERATE;
	}

	/**
	 * Final authorization check for a caller that already holds its own named lock. Recalculating
	 * access codes may take another named lock on old MySQL and release the caller's one, so a pending
	 * marker is a conservative refusal; otherwise the decision reads the materialised rows directly.
	 */
	public function canGrantFromMaterializedCodes(int $userId, int $documentId): bool
	{
		if (
			$userId <= 0
			|| CollectionAccessService::hasPendingUserAccessCodes($userId)
			|| !$this->hasModuleAccess($userId)
		)
		{
			return false;
		}

		$collectionId = $this->resolveCollectionId($documentId);
		if ($collectionId <= 0 || $this->filterActiveRealUsers([$userId]) === [])
		{
			return false;
		}

		$snapshot = CollectionAccessService::getUserAccessSnapshot(
			$collectionId,
			$userId,
			CollectionAccessService::readMaterializedUserAccessCodes($userId),
		);

		return $snapshot['effective'] >= CollectionAccessService::LEVEL_MODERATE;
	}

	/**
	 * The audience of the request, a batch at a time: the walk both public answers are made of, and
	 * the reason they cannot disagree. Lazy on purpose - "is anyone there" stops at the first batch
	 * that holds someone, while "who is there" takes them all.
	 *
	 * @param bool $reportTruncation whether a full candidate set is worth writing down. It is for the
	 *             audience of a delivery, where someone may go unasked, and not for the probe behind
	 *             a refused read, which a truncated set answers just as correctly - and which runs on
	 *             every follow of a foreign link.
	 * @return \Generator<int, int[]>
	 */
	private function eligibleBatches(int $documentId, int $requesterId, bool $reportTruncation): \Generator
	{
		$collectionId = $this->resolveCollectionId($documentId);
		if ($collectionId <= 0)
		{
			return;
		}

		// One walk: the chunks below share its ACL read and its recalculation budget, and the next
		// delivery tick - a background hit runs many of them in one process - starts a walk of its own.
		$walk = new CollectionAccessWalk();

		$candidates = $this->collectCandidates($collectionId);
		if ($reportTruncation && count($candidates) === DocumentAccessService::MAX_PERSONAL_RECIPIENTS)
		{
			$this->logCandidateLimit($collectionId);
		}

		foreach (array_chunk($candidates, CollectionAccessService::QUERY_CHUNK_SIZE) as $batch)
		{
			yield $this->filterByEffectiveLevel(
				$collectionId,
				$this->filterActiveRealUsers($this->withoutRequester($batch, $requesterId)),
				$walk,
			);
		}
	}

	/**
	 * The global `note_access` right, read the way the module's controller filter reads it. The access
	 * controller takes the user's codes from b_user_access as they are and never recalculates them,
	 * so this is safe under a named lock as well.
	 */
	private function hasModuleAccess(int $userId): bool
	{
		return AccessController::getInstance($userId)->check(ActionDictionary::ACTION_NOTE_ACCESS);
	}

	private function resolveCollectionId(int $documentId): int
	{
		if ($documentId <= 0)
		{
			return 0;
		}

		$row = DocumentTable::query()
			->setSelect(['COLLECTION_ID'])
			->where('ID', $documentId)
			->setLimit(1)
			->fetch()
		;

		return $row === false ? 0 : (int)$row['COLLECTION_ID'];
	}

	/**
	 * The lowest user ids the explicit moderate rows of the collection cover, ascending, up to the
	 * shared cap. The split of the codes is the shared one
	 * ({@see CollectionAccessService::splitSubjectCodes()}); personal codes and expanded group codes
	 * then share one set and one cap: a person named by both spends one place in it, and the order is
	 * the one both methods walk.
	 *
	 * Each expansion is capped on its own before the union is: a source contributes its own lowest
	 * ids, so the lowest ids of the union are all present among them and the cut is the right one.
	 *
	 * @return int[]
	 */
	private function collectCandidates(int $collectionId): array
	{
		$split = CollectionAccessService::splitSubjectCodes($this->moderatorCodes($collectionId));
		$userIds = array_fill_keys($split['userIds'], true);

		foreach (array_chunk($split['lookupCodes'], CollectionAccessService::QUERY_CHUNK_SIZE) as $chunk)
		{
			// The cap bounds the QUERY, not the loop over its rows: one department code can cover the
			// whole portal, and fetching all of it to throw the tail away is the cost being avoided.
			// Ascending and up to the whole cap per chunk, unlike the push fan-out: both methods here
			// have to agree on WHO is in the audience, so the cut has to fall in one definite place.
			$rows = UserAccessTable::query()
				->setSelect(['USER_ID'])
				->whereIn('ACCESS_CODE', $chunk)
				->setDistinct()
				->addOrder('USER_ID', 'ASC')
				->setLimit(DocumentAccessService::MAX_PERSONAL_RECIPIENTS)
				->exec()
			;
			while ($row = $rows->fetch())
			{
				$userId = (int)$row['USER_ID'];
				if ($userId > 0)
				{
					$userIds[$userId] = true;
				}
			}
		}

		$userIds = array_keys($userIds);
		sort($userIds);

		return array_slice($userIds, 0, DocumentAccessService::MAX_PERSONAL_RECIPIENTS);
	}

	/**
	 * Subject codes of the collection ACL that name a moderator. `'*'` is not among them:
	 * getCollectionPermissions() leaves the policy row out, and the policy is deliberately not an
	 * audience - it is weighed later, as part of everyone's level.
	 *
	 * @return string[]
	 */
	private function moderatorCodes(int $collectionId): array
	{
		$codes = [];
		foreach (CollectionAccessService::getCollectionPermissions($collectionId) as $permission)
		{
			$code = (string)($permission['subjectCode'] ?? '');
			$level = CollectionAccessService::normalizePermissionLevel($permission['level'] ?? null);
			if ($code !== '' && $level >= CollectionAccessService::LEVEL_MODERATE)
			{
				$codes[] = $code;
			}
		}

		return array_values(array_unique($codes));
	}

	/**
	 * @param int[] $userIds
	 * @return int[] in the order they came in
	 */
	private function withoutRequester(array $userIds, int $requesterId): array
	{
		return array_values(array_filter($userIds, static fn(int $userId): bool => $userId !== $requesterId));
	}

	/**
	 * @param int[] $userIds
	 * @return int[] those of them that are an active, real user, in the order they came in
	 */
	private function filterActiveRealUsers(array $userIds): array
	{
		if ($userIds === [])
		{
			return [];
		}

		$rows = UserTable::query()
			->setSelect(['ID'])
			->whereIn('ID', $userIds)
			->where('ACTIVE', 'Y')
			->where('IS_REAL_USER', 'Y')
			->fetchAll()
		;

		$allowed = array_fill_keys(array_map(static fn(array $row): int => (int)$row['ID'], $rows), true);

		return array_values(array_filter($userIds, static fn(int $userId): bool => isset($allowed[$userId])));
	}

	/**
	 * @param int[] $userIds
	 * @return int[] those of them whose effective level on the collection is moderate
	 */
	private function filterByEffectiveLevel(int $collectionId, array $userIds, CollectionAccessWalk $walk): array
	{
		if ($userIds === [])
		{
			return [];
		}

		$snapshots = CollectionAccessService::getUsersAccessSnapshots($collectionId, $userIds, $walk);

		return array_values(array_filter(
			$userIds,
			static fn(int $userId): bool => (int)($snapshots[$userId]['effective'] ?? CollectionAccessService::LEVEL_NONE)
				>= CollectionAccessService::LEVEL_MODERATE,
		));
	}

	/**
	 * Says the cap was reached and the audience may be short of what the ACL covers - it does not
	 * claim anyone was actually left out. Telling those apart would mean counting the whole
	 * audience, which is the work the cap exists to avoid.
	 */
	private function logCandidateLimit(int $collectionId): void
	{
		\CEventLog::Add([
			'SEVERITY' => \CEventLog::SEVERITY_WARNING,
			'AUDIT_TYPE_ID' => 'NOTE_ACCESS_REQUEST_AUDIENCE_TRUNCATED',
			'MODULE_ID' => 'note',
			'DESCRIPTION' => 'AccessRequestRecipientResolver: collection ' . $collectionId
				. ' reached the candidate limit of ' . DocumentAccessService::MAX_PERSONAL_RECIPIENTS
				. ', the moderator audience of the notification may be truncated',
		]);
	}
}
