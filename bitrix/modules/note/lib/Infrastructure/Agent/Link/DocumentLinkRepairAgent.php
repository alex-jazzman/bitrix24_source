<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Agent\Link;

use Bitrix\Note\Internal\Repository\DocumentRepository;

/**
 * Compatible hand-off of ONE document to the queue of
 * {@see \Bitrix\Note\Infrastructure\Agent\Freshness\DerivedProjectionAgent}, then removes itself.
 *
 * A failed link rebuild raises the document's IS_DERIVED_STALE flag, and the projection agent rebuilds
 * it from there; nothing registers a row of this agent. The class serves the rows registered by earlier
 * versions — one b_agent row per document, the id and the attempt number carried by the row's NAME, which
 * CAgent evaluates with the two ints only. Such a row raises the flag and returns '', which deletes it. A
 * failed hand-off returns the very same expression and the row stays for the next run: '' would delete
 * the only record of the document. The attempt number limits nothing.
 */
final class DocumentLinkRepairAgent
{
	/**
	 * @return string '' once the document is in the queue (deletes this agent), otherwise the same expression
	 */
	public static function run(int $documentId = 0, int $attempt = 1): string
	{
		if ($documentId <= 0)
		{
			return '';
		}

		try
		{
			(new DocumentRepository())->markDerivedStale([$documentId]);

			return '';
		}
		catch (\Throwable $e)
		{
			self::logError(
				'DocumentLinkRepairAgent: handing document ' . $documentId . ' to the projection queue failed: '
				. $e->getMessage(),
			);
		}

		return self::expression($documentId, $attempt);
	}

	/**
	 * Puts the document into the projection queue; registers no row.
	 */
	public static function schedule(int $documentId): void
	{
		if ($documentId <= 0)
		{
			return;
		}

		(new DocumentRepository())->markDerivedStale([$documentId]);
	}

	/**
	 * Every value is cast to int on the way in: the string is eval'd by the agent framework, so
	 * nothing but integers may reach it.
	 */
	public static function expression(int $documentId, int $attempt): string
	{
		return self::class . '::run(' . (int)$documentId . ', ' . (int)$attempt . ');';
	}

	private static function logError(string $message): void
	{
		\CEventLog::Add([
			'SEVERITY' => \CEventLog::SEVERITY_ERROR,
			'AUDIT_TYPE_ID' => 'NOTE_DOCUMENT_LINK_REPAIR_ERROR',
			'MODULE_ID' => 'note',
			'DESCRIPTION' => $message,
		]);
	}
}
