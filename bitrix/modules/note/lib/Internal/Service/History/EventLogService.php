<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\History;

use Bitrix\Main\Type\DateTime;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Entity\History\Event;
use Bitrix\Note\Internal\Entity\History\Source;
use Bitrix\Note\Internal\Integration\Pull\HistoryPullGateway;
use Bitrix\Note\Internal\Model\EventTable;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Repository\EventAuthorRepository;
use Bitrix\Note\Internal\Repository\EventRepository;
use Bitrix\Note\Internal\Service\Template\TemplateChangeTracker;

/**
 * Single write point for note's activity history (b_note_event). Fact-only records —
 * no payload/DETAILS (see EventTable). Modeled after PushNotificationService: a plain
 * Internal\Service invoked from Public\Command after a successful domain mutation.
 *
 * This service only writes: the caller (a command) owns the surrounding transaction
 * and is responsible for checking Configuration::isActivityEnabled() around the whole
 * "version + event + co-authors" write block before calling record(). After the insert
 * it also fires a best-effort live-push (HistoryPullGateway) so an open history sidebar
 * can splice the new event in without a re-fetch — see HistoryPullGateway for the
 * transaction/rollback trade-off.
 *
 * A template has no history: nothing is written or pushed for it. A content change of a template only
 * marks it edited (see TemplateChangeTracker).
 */
class EventLogService
{
	private const TYPE_CONTENT_CHANGED = 'content_changed';

	public function __construct(
		private readonly EventRepository $eventRepository = new EventRepository(),
		private readonly HistoryPullGateway $pullGateway = new HistoryPullGateway(),
		private readonly EventAuthorRepository $eventAuthorRepository = new EventAuthorRepository(),
		private readonly DocumentRepository $documentRepository = new DocumentRepository(),
		private readonly TemplateChangeTracker $templateChangeTracker = new TemplateChangeTracker(),
	) {}

	/**
	 * @param int[] $authorIds co-authors for a content_changed event; persisted here (before the
	 *   push) rather than by the caller so HistoryPullGateway::enrichOne() sees the full author set
	 *   in its payload. Emitting the push before saveAuthors made the pushed tile carry only the
	 *   actor, so the activity-line chip showed a single avatar until a reload while the sidebar
	 *   feed (read later) already listed every co-author.
	 * @param int|null $restoredFromVersionId source version of a restore, set by the restore path only;
	 *   it reaches both the stored row and the live-pushed event.
	 * @param DateTime|null $restoredFromCreatedAt when that source version was made, kept with the
	 *   event so the feed can still date the restore once the version itself has expired.
	 * @return int the event id; 0 for a template, which records nothing
	 */
	public function record(
		string $scope,
		int $entityId,
		string $type,
		?int $userId,
		?int $versionId = null,
		array $authorIds = [],
		?Source $source = null,
		?int $restoredFromVersionId = null,
		?DateTime $restoredFromCreatedAt = null,
	): int
	{
		if (
			$scope === EventTable::SCOPE_DOCUMENT
			&& DocumentAccessService::resolveKind($entityId) === DocumentAccessService::KIND_TEMPLATE
		)
		{
			if ($type === self::TYPE_CONTENT_CHANGED)
			{
				$this->markTemplateEdited($entityId);
			}

			return 0;
		}

		$event = Event::create(
			$scope,
			$entityId,
			$type,
			$userId,
			$versionId,
			$source ?? SourceContext::get(),
			$restoredFromVersionId,
			$restoredFromCreatedAt,
		);
		$eventId = $this->eventRepository->save($event);

		if ($authorIds !== [])
		{
			$this->eventAuthorRepository->saveAuthors($eventId, $authorIds);
		}

		$this->pullGateway->emit(
			new Event(
				$eventId,
				$scope,
				$entityId,
				$type,
				$userId,
				$versionId,
				$event->getCreatedAt(),
				$event->getSource(),
				$event->getRestoredFromVersionId(),
				$event->getRestoredFromCreatedAt(),
			),
		);

		return $eventId;
	}

	/**
	 * Registers an event with an explicit historical CREATED_AT and NO live-push — used
	 * for the lazy 'created' backfill of pre-history documents. The push is deliberately
	 * skipped: this is not a "live" event, and the drainer's freshness floor would ignore
	 * it anyway (see NotificationDrainAgent).
	 */
	public function recordHistorical(string $scope, int $entityId, string $type, int $userId, DateTime $createdAt): int
	{
		if (
			$scope === EventTable::SCOPE_DOCUMENT
			&& DocumentAccessService::resolveKind($entityId) === DocumentAccessService::KIND_TEMPLATE
		)
		{
			return 0;
		}

		return $this->eventRepository->save(Event::createAt($scope, $entityId, $type, $userId, null, $createdAt));
	}

	/**
	 * Batch counterpart of record() for bulk tree operations: writes one fact-only event per
	 * entity so history parity with the single-command paths is preserved. Deliberately fires NO
	 * live-push (HistoryPullGateway) — a large selection would otherwise storm every open sidebar
	 * with per-event pushes; the drainer/re-fetch covers eventual delivery. Best-effort as a whole
	 * (one try/catch, one flag check), mirroring the single commands' event block.
	 *
	 * @param int[] $entityIds
	 */
	public function recordMany(
		string $scope,
		array $entityIds,
		string $type,
		int $userId,
		?Source $source = null,
	): void
	{
		if (!\Bitrix\Note\Internal\Configuration::isActivityEnabled())
		{
			return;
		}

		$normalized = array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $entityIds),
			static fn(int $id): bool => $id > 0,
		)));
		if ($normalized === [])
		{
			return;
		}

		try
		{
			if ($scope === EventTable::SCOPE_DOCUMENT)
			{
				$templateIds = $this->documentRepository->findTemplateIds($normalized);
				$normalized = array_values(array_diff($normalized, $templateIds));
			}

			$source ??= SourceContext::get();
			foreach ($normalized as $id)
			{
				$this->eventRepository->save(Event::create($scope, $id, $type, $userId, null, $source));
			}
		}
		catch (\Throwable)
		{
		}
	}

	/**
	 * Best-effort like the history itself: the mark must not undo the edit it describes.
	 */
	private function markTemplateEdited(int $templateId): void
	{
		try
		{
			$this->templateChangeTracker->markEdited($templateId);
		}
		catch (\Throwable)
		{
		}
	}
}
