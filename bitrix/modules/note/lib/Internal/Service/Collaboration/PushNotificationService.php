<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Collaboration;

use Bitrix\Main\Application;
use Bitrix\Main\Loader;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Model\Document;
use Bitrix\Note\Internal\Service\PersonalList\PersonalListAudienceResolver;
use Bitrix\Pull\Event;

class PushNotificationService
{
	public const REALTIME_BATCH_THRESHOLD = 500;

	// Single pull command for every "your shared tree changed, refetch it" signal — both the ACL
	// cascade (EVENT-01) and plain tree changes inside an already granted subtree.
	public const COMMAND_ACCESS_CASCADE = 'documentAccessCascade';

	// An open access request of the recipient was closed without a grant (AC-019). The payload names
	// the document and nothing else: the client re-reads its own access snapshot, so neither the reason
	// of the close nor anything about the article travels with it.
	public const COMMAND_ACCESS_REQUEST_CLOSED = 'documentAccessRequestClosed';

	// Addressed to the owners of personal-list rows: re-read favorites and subscriptions. Names the knowledge
	// base and nothing else.
	public const COMMAND_PERSONAL_LISTS_CHANGED = 'personalListsChanged';

	// Removals whose initiator gets the addressed copy: the knowledge-base channel skips them, so their
	// other tabs would keep the row.
	private const INITIATOR_PERSONAL_LIST_COMMANDS = ['documentArchive', 'documentDelete'];

	private const TAG_DOCUMENT_PREFIX = 'NOTE_DOC_';
	private const TAG_DOCUMENT_ACL_SUFFIX = '_ACL';
	private const TAG_AWARENESS_PREFIX = 'NOTE_DOC_AWARE_';
	private const TAG_COLLECTION_PREFIX = 'NOTE_COLLECTION_';
	private const TAG_COLLECTION_ACL_SUFFIX = '_ACL';
	private const TAG_GLOBAL = 'NOTE_GLOBAL';
	private const MODULE_ID = 'note';

	private ?PersonalListAudienceResolver $personalListAudienceResolver = null;

	public function sendDocumentPatch(
		int $documentId,
		int $skipUserId,
		string $patch,
		?string $cursor = null,
		?int $patchId = null,
		?int $prevPatchId = null,
		?int $journalBaseId = null,
		// A patch written on the server on behalf of a user is news to every session of that user, including
		// the ones that did not send it; skip_users would cut off all of them.
		bool $skipInitiator = true,
		// What the patch did to the document, for the readers to show: given by an edit through REST only.
		?array $edit = null,
	): void
	{
		$params = [
			'documentId' => $documentId,
			'patch' => $patch,
			'userId' => $skipUserId,
		];

		if ($cursor !== null && $cursor !== '')
		{
			$params['cursor'] = $cursor;
		}

		// Patch continuity. The id alone cannot express it: b_note_document_updates.ID is a
		// table-wide auto-increment, so the patches of one document are numbered with gaps whenever
		// other documents are edited at the same time. prevPatchId names the previous patch OF THIS
		// DOCUMENT, so a receiver knows it missed nothing exactly when prevPatchId equals its own
		// cursor. All three keys are optional — an older client ignores them.
		if ($patchId !== null)
		{
			$params['patchId'] = $patchId;
		}

		if ($prevPatchId !== null)
		{
			$params['prevPatchId'] = $prevPatchId;
		}

		// Journal waterline: the id below which this document has no journal rows left. A zero
		// prevPatchId alone says only "nothing precedes me in the journal", which reads the same whether
		// the journal was cut below what the receiver had applied or below what it never received; taken
		// for the former, the receiver advances its cursor over a hole and later persists that gap as the
		// authoritative state. The waterline separates the two cases. Sent only where it can do that work
		// (see SavePatchCommand::readJournalBaseId), 0 otherwise.
		if ($journalBaseId !== null)
		{
			$params['journalBaseId'] = $journalBaseId;
		}

		if ($edit !== null)
		{
			$params['edit'] = $edit;
		}

		$this->sendByTag(
			self::TAG_DOCUMENT_PREFIX . $documentId,
			'documentPatchReceived',
			$params,
			$skipInitiator ? [$skipUserId] : [],
		);
	}

	public function sendAwareness(int $documentId, int $skipUserId, array $data): void
	{
		$this->sendByTag(
			self::TAG_AWARENESS_PREFIX . $documentId,
			'documentAwareness',
			array_merge($data, ['documentId' => $documentId]),
			[$skipUserId],
		);
	}

	public function sendToDocument(int $documentId, string $command, array $params, ?int $initiatorUserId = null): void
	{
		$this->sendByTag(
			self::TAG_DOCUMENT_PREFIX . $documentId,
			$command,
			$params,
			$initiatorUserId !== null ? [$initiatorUserId] : [],
		);
	}

	public function sendToDocumentAcl(int $documentId, string $command, array $params, ?int $initiatorUserId = null): void
	{
		$this->sendByTag(
			self::TAG_DOCUMENT_PREFIX . $documentId . self::TAG_DOCUMENT_ACL_SUFFIX,
			$command,
			$params,
			$initiatorUserId !== null ? [$initiatorUserId] : [],
		);
	}

	public function sendToCollection(int $collectionId, string $command, array $params, ?int $initiatorUserId = null): void
	{
		$this->sendByTag(
			self::TAG_COLLECTION_PREFIX . $collectionId,
			$command,
			$params,
			$initiatorUserId !== null ? [$initiatorUserId] : [],
		);
	}

	public function sendToCollectionAcl(int $collectionId, string $command, array $params, ?int $initiatorUserId = null): void
	{
		$this->sendByTag(
			self::TAG_COLLECTION_PREFIX . $collectionId . self::TAG_COLLECTION_ACL_SUFFIX,
			$command,
			$params,
			$initiatorUserId !== null ? [$initiatorUserId] : [],
		);
	}

	/**
	 * $operationId names the one overwrite this push reports, so a tab that asked for it can recognise its
	 * own operation and let the rest through as somebody else's. Without it the tab has only the document
	 * id to correlate on, and a foreign overwrite whose push happens to arrive first would be taken for
	 * the answer to its own request and applied over the editing it has open.
	 *
	 * Every overwrite has a name: one a tab did not ask for (a REST overwrite) carries a name generated by
	 * the server, which no tab claims, so it is handled as a foreign write. Only an overwrite the tab itself
	 * named is its own.
	 */
	public function sendDocumentContentOverwritten(
		int $documentId,
		int $byUserId,
		bool $overwrite,
		string $operationId,
	): void
	{
		$params = [
			'documentId' => $documentId,
			'byUserId' => $byUserId,
			'overwrite' => $overwrite,
			'ts' => time(),
			'operationId' => $operationId,
		];
		// The initiator under the name the other operation pushes carry it by: a tab takes the push for the
		// answer to its own request only when both the operation and the initiator match.
		if ($byUserId > 0)
		{
			$params['initiatorUserId'] = $byUserId;
		}

		// No initiator skip: an REST overwrite is out-of-band, so even the initiator's own open
		// editor (a different session under the same user-id) must receive it and rebuild.
		$this->sendToDocument($documentId, 'documentContentOverwritten', $params);
	}

	public function sendGlobal(string $command, array $params, ?int $initiatorUserId = null): void
	{
		$this->sendByTag(
			self::TAG_GLOBAL,
			$command,
			$params,
			$initiatorUserId !== null ? [$initiatorUserId] : [],
		);
	}

	public function sendToUserChannel(int $userId, string $command, array $params): void
	{
		if (!Loader::includeModule('pull'))
		{
			return;
		}

		Event::add($userId, [
			'module_id' => self::MODULE_ID,
			'command' => $command,
			'params' => $params,
		]);
	}

	/**
	 * Tells the requester's open "not enough rights" screen of this document that its request is gone
	 * without a grant, so it asks the server what it may do now. Addressed to the one person, which is
	 * why it does not depend on the ACL broadcast switch; a grant is announced by the access cascade.
	 *
	 * The caller sends it once the close is committed, outside any transaction of its own.
	 */
	public function sendAccessRequestClosed(int $requesterId, int $documentId): void
	{
		if ($requesterId <= 0 || $documentId <= 0)
		{
			return;
		}

		$this->sendToUserChannel($requesterId, self::COMMAND_ACCESS_REQUEST_CLOSED, ['documentId' => $documentId]);
	}

	/**
	 * One event addressed to the whole audience instead of one call per recipient.
	 *
	 * Pull collapses identical payloads into a single message either way (it keys pending messages by
	 * a hash of their parameters and merges the user lists), but the per-call work — normalising the
	 * parameters, encoding them, hashing them — is paid once per call. An ACL cascade over a large
	 * audience pays it thousands of times for one and the same payload.
	 *
	 * @param int[] $userIds
	 */
	public function sendToUserChannels(array $userIds, string $command, array $params): void
	{
		if (!Loader::includeModule('pull'))
		{
			return;
		}

		$recipients = array_values(array_unique(array_filter(
			array_map(static fn($userId): int => (int)$userId, $userIds),
			static fn(int $userId): bool => $userId > 0,
		)));
		if (empty($recipients))
		{
			return;
		}

		Event::add($recipients, [
			'module_id' => self::MODULE_ID,
			'command' => $command,
			'params' => $params,
		]);
	}

	/**
	 * The batch form of sendToUserChannels() for a caller that has to know whether the event was taken:
	 * true once pull has queued it for every recipient (queued, not delivered), false otherwise. Nobody to
	 * address counts as queued.
	 *
	 * @param int[] $userIds
	 */
	public function queueToUserChannels(array $userIds, string $command, array $params): bool
	{
		$recipients = array_values(array_unique(array_filter(
			array_map(static fn($userId): int => (int)$userId, $userIds),
			static fn(int $userId): bool => $userId > 0,
		)));
		if (empty($recipients))
		{
			return true;
		}

		if (!Loader::includeModule('pull'))
		{
			return false;
		}

		return Event::add($recipients, [
			'module_id' => self::MODULE_ID,
			'command' => $command,
			'params' => $params,
		]) === true;
	}

	/**
	 * Collection-level event + optional NOTE_GLOBAL broadcast, single dispatchAfterCommit
	 * closure, threshold-aware payload (documentIds list under the threshold, requestRefetch
	 * flag above it).
	 *
	 * Per-document fan-out is intentionally absent: open editors listen on NOTE_COLLECTION_{cid}
	 * for documentArchive/documentDelete/collectionArchive/collectionDelete and decide locally
	 * (by documentIds match, or by re-fetching their own meta on requestRefetch).
	 *
	 * @param array<int|string> $documentIds  Subtree ids touched by the operation (used by sidebar + open editors to match their own id).
	 * @param array<string, mixed> $collectionPayloadExtra  Extra fields merged into the payload (next to collectionId / documentIds / requestRefetch).
	 * @param string|null $globalCommand  Optional NOTE_GLOBAL broadcast (e.g. collection lifecycle).
	 * @param array<string, mixed> $globalPayload  Payload for the global broadcast.
	 * @param array<string, mixed> $granteePayloadExtra  Extra fields for the personal fan-out; only what a
	 *                                                   document-level grantee is allowed to learn.
	 * @param (\Closure(): bool)|null $notifyOwners  Addresses the owners of personal-list rows and tells whether
	 *                                              the whole audience was queued. Given, it runs first in the job,
	 *                                              the grantee copies leave from the same job after it, and every
	 *                                              copy carries `ownersNotified: true` when it said yes.
	 */
	public function emitDocumentCascade(
		int $collectionId,
		array $documentIds,
		string $collectionCommand,
		array $collectionPayloadExtra = [],
		?int $initiatorUserId = null,
		?string $globalCommand = null,
		array $globalPayload = [],
		array $granteePayloadExtra = [],
		int $threshold = self::REALTIME_BATCH_THRESHOLD,
		?\Closure $notifyOwners = null,
	): void
	{
		$normalizedIds = array_values(array_map('intval', $documentIds));
		$requestRefetch = count($normalizedIds) > $threshold;

		$collectionPayload = $collectionPayloadExtra + ['collectionId' => $collectionId];
		if ($requestRefetch)
		{
			$collectionPayload['requestRefetch'] = true;
		}
		else
		{
			$collectionPayload['documentIds'] = $normalizedIds;
		}

		// The access cascade runs its own personal fan-out (it knows the exact affected subjects),
		// so mirroring it here would only resolve the same recipients twice. Everything else that
		// travels this path means "these documents left the tree" and is applied in place by the
		// recipient, under the same command name.
		//
		// The payload is rebuilt from the ids alone, NOT forwarded: collectionPayloadExtra can carry
		// collection-wide data (recycleBinMap on collectionDelete) about documents a grantee never
		// had access to. The ids they do not hold are ignored client-side; anything else is theirs
		// to not receive - granteePayloadExtra is the opt-in for fields safe to share.
		$granteeDelivery = null;
		if ($collectionCommand !== self::COMMAND_ACCESS_CASCADE)
		{
			$granteePayload = $granteePayloadExtra + ($requestRefetch
				? ['requestRefetch' => true]
				: ['documentIds' => $normalizedIds])
			;
			if ($notifyOwners === null)
			{
				$this->notifyDocumentGrantees(
					$collectionId,
					$normalizedIds,
					$initiatorUserId,
					$collectionCommand,
					$granteePayload,
				);
			}
			else
			{
				$granteeDelivery = $this->resolveGranteeDelivery(
					$collectionId,
					$normalizedIds,
					$initiatorUserId,
					$collectionCommand,
					$granteePayload,
				);
			}
		}

		$this->dispatchAfterCommit(function () use (
			$collectionId,
			$collectionCommand,
			$collectionPayload,
			$initiatorUserId,
			$globalCommand,
			$globalPayload,
			$normalizedIds,
			$notifyOwners,
			$granteeDelivery,
		): void {
			$flag = $notifyOwners !== null && $notifyOwners() ? ['ownersNotified' => true] : [];

			$this->sendToCollection($collectionId, $collectionCommand, $collectionPayload + $flag, $initiatorUserId);

			if ($globalCommand !== null)
			{
				$this->sendGlobal($globalCommand, $globalPayload + $flag, $initiatorUserId);
			}

			if ($granteeDelivery !== null)
			{
				$this->sendToUserChannels(
					$granteeDelivery['userIds'],
					$collectionCommand,
					$granteeDelivery['payload'] + $flag,
				);
			}

			if (
				$initiatorUserId !== null
				&& in_array($collectionCommand, self::INITIATOR_PERSONAL_LIST_COMMANDS, true)
				&& $this->getPersonalListAudienceResolver()->ownsAnyRow($initiatorUserId, $collectionId, $normalizedIds)
			)
			{
				$this->queueToUserChannels(
					[$initiatorUserId],
					self::COMMAND_PERSONAL_LISTS_CHANGED,
					['collectionId' => $collectionId],
				);
			}
		});
	}

	/**
	 * Mirrors a document-tree change to the personal pull channel of every user who sees those
	 * documents only through a document-level grant (the "Shared with me" section).
	 *
	 * Such a user is not subscribed to NOTE_COLLECTION_{cid} — and must not be, the collection
	 * channel carries titles of documents they cannot see — so the collection cascade never
	 * reaches them and their tree would stay stale until a page reload.
	 *
	 * Recipients are resolved synchronously: by the time the deferred job runs, the ACL rows the
	 * lookup relies on may already be gone (revoke, hard delete).
	 *
	 * The default command is the coarse "refetch your section" cascade. Pass a concrete tree command
	 * instead whenever the change can be applied in place (rename, new child, removal): the payload
	 * is forwarded as-is plus a `sharedScope` marker, which routes it to the accessible-tree
	 * namespace on the client — the recipient has no collection tree to patch.
	 *
	 * @param array<int|string> $documentIds documents whose audience must be notified
	 * @param array<string, mixed> $params payload for a concrete tree command (ignored for the cascade)
	 */
	public function notifyDocumentGrantees(
		int $collectionId,
		array $documentIds,
		?int $skipUserId = null,
		string $command = self::COMMAND_ACCESS_CASCADE,
		array $params = [],
	): void
	{
		$delivery = $this->resolveGranteeDelivery($collectionId, $documentIds, $skipUserId, $command, $params);
		if ($delivery === null)
		{
			return;
		}

		$this->dispatchAfterCommit(function () use ($delivery, $command): void {
			$this->sendToUserChannels($delivery['userIds'], $command, $delivery['payload']);
		});
	}

	/**
	 * The synchronous half of {@see notifyDocumentGrantees()}: who gets the personal copy and what it says,
	 * for a caller that sends it from a job of its own. Null when there is nobody to send it to.
	 *
	 * @param array<int|string> $documentIds
	 * @param array<string, mixed> $params
	 * @return array{userIds: int[], payload: array<string, mixed>}|null
	 */
	public function resolveGranteeDelivery(
		int $collectionId,
		array $documentIds,
		?int $skipUserId,
		string $command,
		array $params,
	): ?array
	{
		$normalizedIds = array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $documentIds),
			static fn(int $id): bool => $id > 0,
		)));
		if ($collectionId <= 0 || empty($normalizedIds))
		{
			return null;
		}

		$userIds = DocumentAccessService::resolveGranteeUserIds($normalizedIds);
		if ($skipUserId !== null)
		{
			$userIds = array_values(array_filter(
				$userIds,
				static fn(int $userId): bool => $userId !== $skipUserId,
			));
		}
		if (empty($userIds))
		{
			return null;
		}

		if ($command === self::COMMAND_ACCESS_CASCADE)
		{
			$payload = count($normalizedIds) > self::REALTIME_BATCH_THRESHOLD
				? ['collectionId' => $collectionId, 'requestRefetch' => true]
				: ['collectionId' => $collectionId, 'documentIds' => $normalizedIds];
		}
		else
		{
			$payload = $params + ['collectionId' => $collectionId, 'sharedScope' => true];
		}

		return ['userIds' => $userIds, 'payload' => $payload];
	}

	/**
	 * `documentCreate` for a new document: to the grantees whose access reaches it and to the knowledge base.
	 *
	 * A document created under a granted subtree is already materialised into the ACL, so its own id resolves
	 * the audience - and only that audience: resolving through the parent would notify users whose grant does
	 * not reach this child.
	 *
	 * @param array<string, mixed> $extra Fields added to both payloads, e.g. the positions a placement moved.
	 */
	public function notifyDocumentCreated(Document $document, ?int $initiatorUserId, array $extra = []): void
	{
		$documentId = (int)$document->getId();
		$collectionId = (int)$document->getCollectionId();
		$payload = [
			'documentId' => $documentId,
			'parentId' => $document->getParentId() !== null ? (int)$document->getParentId() : null,
			'title' => (string)$document->getTitle(),
			'emoji' => $document->getEmoji(),
			'position' => (int)$document->getPosition(),
			'hasChildren' => false,
		];

		$this->notifyDocumentGrantees($collectionId, [$documentId], $initiatorUserId, 'documentCreate', $payload + $extra);

		$collectionPayload = ['documentId' => $documentId, 'collectionId' => $collectionId] + $payload + $extra;
		$this->dispatchAfterCommit(function () use ($collectionId, $collectionPayload, $initiatorUserId): void {
			$this->sendToCollection($collectionId, 'documentCreate', $collectionPayload, $initiatorUserId);
		});
	}

	/**
	 * Defers emission until after the HTTP response is sent. By that point
	 * Bitrix has either committed the surrounding transaction or aborted
	 * the request with an exception, so receivers never observe state the
	 * initiator later rolled back.
	 */
	public function dispatchAfterCommit(callable $emitter): void
	{
		Application::getInstance()->addBackgroundJob($emitter);
	}

	public function sendByTag(string $tag, string $command, array $params, array $skipUsers = []): void
	{
		if (!Loader::includeModule('pull'))
		{
			return;
		}

		\CPullWatch::AddToStack(
			$tag,
			[
				'module_id' => self::MODULE_ID,
				'command' => $command,
				'params' => $params,
				'skip_users' => $skipUsers,
			],
		);
	}

	private function getPersonalListAudienceResolver(): PersonalListAudienceResolver
	{
		return $this->personalListAudienceResolver ??= new PersonalListAudienceResolver();
	}
}
