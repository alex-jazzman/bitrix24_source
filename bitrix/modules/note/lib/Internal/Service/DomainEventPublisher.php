<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service;

use Bitrix\Main\Application;
use Bitrix\Main\Event;
use Bitrix\Note\Internal\Enum\WriteSource;
use Bitrix\Note\Internal\Service\Template\TemplateChangeTracker;
use Bitrix\Note\Internal\Service\Template\TemplatesCollection;
use Bitrix\Note\Public\Event\OnDocumentContentSettledEvent;
use Bitrix\Note\Public\Event\OnDocumentLifecycleEvent;

/**
 * Publishes note domain backend-events (EVENT-NOTE-01 / EVENT-NOTE-02).
 *
 * This is note-internal machinery: only note's own commands emit its domain events. The published
 * contract lives in the {@see OnDocumentLifecycleEvent} / {@see OnDocumentContentSettledEvent} value
 * objects (Public); this class only assembles them and defers the send.
 *
 * Emission is deferred to after-REQUEST, not bound to a specific transaction commit: like
 * {@see \Bitrix\Note\Internal\Service\Collaboration\PushNotificationService::dispatchAfterCommit},
 * the actual `Event::send()` runs from a background job once the surrounding request has finished.
 * For the common case — the command's own mutation commits within the request — this is effectively
 * after-commit. It is NOT a real commit hook, so if a caller wraps the command in an OUTER transaction
 * that later rolls back, the event still fires: subscribers must tolerate a spurious/stale event.
 * (The RAG sync subscriber is idempotent — content is fingerprinted and reconciled — so a stale event
 * self-corrects on the next drain/reconcile rather than corrupting state.) A true commit-bound emission
 * would need a framework transaction-commit subscription that Bitrix Main does not expose.
 *
 * A template is no article: it never reaches the subscribers (bizproc, RAG). Its ids are dropped from a
 * lifecycle event, and settled content of a template only refreshes its description.
 */
class DomainEventPublisher
{
	public function __construct(
		private readonly TemplateChangeTracker $templateChangeTracker = new TemplateChangeTracker(),
	)
	{
	}

	/**
	 * EVENT-NOTE-01 — onDocumentLifecycle.
	 *
	 * @param string $reason One of OnDocumentLifecycleEvent reason constants.
	 * @param int|null $collectionId For `moved` — the NEW collection; null only for `hardDeleted`.
	 * @param int[] $documentIds Full list of affected document ids.
	 * @param array{collectionId: int, parentId: int|null}|null $from Only for `moved` — old root location.
	 * @param array{collectionId: int, parentId: int|null}|null $to Only for `moved` — new root location.
	 * @param int|null $initiatorId Who performed the write; null when the command has no user.
	 * @param WriteSource|null $writeSource Where the write came from; null means the default source.
	 */
	public function emitLifecycle(
		string $reason,
		?int $collectionId,
		array $documentIds,
		?array $from = null,
		?array $to = null,
		?int $initiatorId = null,
		?WriteSource $writeSource = null,
	): void
	{
		// A template lives only in the templates base and is never announced. The base is the event's own,
		// so no read is needed; a hard delete (no base) drops its templates itself, its rows being gone.
		if ($collectionId !== null && TemplatesCollection::isTemplates($collectionId))
		{
			return;
		}

		$event = new OnDocumentLifecycleEvent(
			$reason,
			$collectionId,
			$documentIds,
			$from,
			$to,
			$initiatorId,
			$writeSource,
		);

		// Empty cascade => nothing to say, unless the event is about the base itself and not about its
		// documents. Normalization already happened in the event ctor, so ask the event here.
		if ($event->getDocumentIds() === [] && $reason !== OnDocumentLifecycleEvent::COLLECTION_HARD_DELETED)
		{
			return;
		}

		$this->dispatchAfterRequest($event);
	}

	/**
	 * EVENT-NOTE-02 — onDocumentContentSettled.
	 *
	 * @param string $reason One of OnDocumentContentSettledEvent reason constants.
	 */
	public function emitContentSettled(string $reason, int $collectionId, int $documentId): void
	{
		if (TemplatesCollection::isTemplates($collectionId))
		{
			// The description and the excerpt are made of the text; a new title does not change them.
			// Best-effort: the content it is made of is already saved.
			if ($reason !== OnDocumentContentSettledEvent::TITLE_CHANGED)
			{
				try
				{
					$this->templateChangeTracker->refreshDescription($documentId);
				}
				catch (\Throwable)
				{
				}
			}

			return;
		}

		$this->dispatchAfterRequest(new OnDocumentContentSettledEvent($reason, $collectionId, $documentId));
	}

	/**
	 * Defers `Event::send()` until after the response is sent — the same mechanism
	 * PushNotificationService uses for lifecycle pushes. Protected as the seam a test reads the sent
	 * events from.
	 */
	protected function dispatchAfterRequest(Event $event): void
	{
		Application::getInstance()->addBackgroundJob(static function () use ($event): void {
			$event->send();
		});
	}
}
