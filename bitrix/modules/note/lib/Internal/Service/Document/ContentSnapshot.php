<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Document;

use Bitrix\Note\Internal\Collaboration\Content\Markdown\RenderResult;
use Bitrix\Note\Internal\Collaboration\Content\ProjectionResult;
use Bitrix\Note\Internal\Collaboration\Crdt\Doc;
use Bitrix\Note\Internal\Service\Collaboration\GenesisState;

/**
 * The content of a document as the server sees it at one moment: the Yjs document with the journal applied, its
 * ProseMirror tree and its markdown. A document without a Yjs state is read through the state the server builds
 * from its markdown; that state exists only in memory until an edit writes it.
 *
 * The markdown is the one the renderer gives; the verdict of every block is the one of the renderer too, the final
 * check of the blocks is the caller's.
 */
final class ContentSnapshot
{
	/**
	 * @param int $lastJournalId the head of the journal the snapshot was read against, 0 for an empty journal
	 * @param list<int> $journalIds ids of the journal rows applied to the state, nothing else is known to be in it;
	 *        none for a state built from the markdown
	 * @param GenesisState|null $genesis the state built from the markdown of a document that has none
	 * @param int $inputBytes base64 length of what the document is read from: the stored state with the journal, or
	 *        the state built from the markdown
	 * @param int $journalBytes base64 length of the journal rows among them
	 */
	public function __construct(
		public readonly string $contentFormat,
		public readonly Doc $doc,
		public readonly ProjectionResult $projection,
		public readonly RenderResult $rendered,
		public readonly int $lastJournalId,
		public readonly array $journalIds,
		public readonly ?GenesisState $genesis,
		public readonly ?int $materializedUptoId,
		public readonly int $inputBytes,
		public readonly int $journalBytes,
	)
	{
	}

	public function getMarkdown(): string
	{
		return $this->rendered->markdown;
	}

	public function isVirtualGenesis(): bool
	{
		return $this->genesis !== null;
	}
}
