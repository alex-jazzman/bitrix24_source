<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Provider;

use Bitrix\Note\Internal\Collaboration\Content\LosslessCheck;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser\MarkdownTooComplexException;
use Bitrix\Note\Internal\Collaboration\Crdt\MemoryExhaustedException;
use Bitrix\Note\Internal\Exceptions\DocumentContentFormatUnsupportedException;
use Bitrix\Note\Internal\Exceptions\DocumentContentTooLargeException;
use Bitrix\Note\Internal\Exceptions\DocumentContentUnreadableException;
use Bitrix\Note\Internal\Exceptions\DocumentNotFoundException;
use Bitrix\Note\Internal\Service\Document\DocumentContentReader;
use Bitrix\Note\Public\Provider\Dto\DocumentContent;
use Bitrix\Note\Public\Provider\Dto\OpaqueBlockExcerpt;

/**
 * The text of a document rendered from the current state (the snapshot with the journal), not the projection
 * stored in MARKDOWN: the text an edit by content is matched against. The rights are the caller's business.
 */
final class DocumentContentProvider
{
	public function __construct(
		private readonly DocumentContentReader $reader = new DocumentContentReader(),
		private readonly LosslessCheck $losslessCheck = new LosslessCheck(),
	)
	{
	}

	/**
	 * @throws DocumentNotFoundException
	 * @throws DocumentContentFormatUnsupportedException
	 * @throws DocumentContentTooLargeException
	 * @throws DocumentContentUnreadableException
	 * @throws MarkdownTooComplexException the stored text of a document without a state does not parse
	 */
	public function getContent(int $documentId): DocumentContent
	{
		$snapshot = $this->reader->read($documentId);
		try
		{
			$rendered = $this->losslessCheck->verify($snapshot->projection->document, $snapshot->rendered);
		}
		catch (MemoryExhaustedException $exception)
		{
			throw DocumentContentReader::tooLargeForMemory($exception);
		}

		return new DocumentContent(
			$documentId,
			$rendered->markdown,
			$rendered->lossless,
			OpaqueBlockExcerpt::listOf($rendered),
		);
	}
}
