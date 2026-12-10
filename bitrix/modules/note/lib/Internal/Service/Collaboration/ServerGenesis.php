<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Collaboration;

use Bitrix\Note\Internal\Collaboration\Content\InvalidTreeException;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser\MarkdownParser;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser\MarkdownTooComplexException;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser\ParseBudget;
use Bitrix\Note\Internal\Collaboration\Content\ProseMirrorProjector;
use Bitrix\Note\Internal\Collaboration\Content\ProseMirrorWriter;
use Bitrix\Note\Internal\Collaboration\Crdt\Compaction;
use Bitrix\Note\Internal\Collaboration\Crdt\CrdtException;
use Bitrix\Note\Internal\Collaboration\Crdt\Doc;
use Bitrix\Note\Internal\Exceptions\DocumentContentTooLargeException;

/**
 * The Yjs state of a document that has none yet, built from its markdown the way the editor builds it when it
 * opens such a document for the first time: the text is read into a document, the document is written into an
 * empty Yjs tree. Nothing is read or written here; whether the document may get the state is
 * {@see CollaborationEligibility::canServerGenesis()}.
 */
final class ServerGenesis
{
	/** @var \Closure(Doc): int */
	private readonly \Closure $clientIdOf;

	/** @var \Closure(): ParseBudget */
	private readonly \Closure $budgetFactory;

	/**
	 * @param \Closure(Doc): int|null $clientIdOf the client id of the transaction that writes the document; a
	 *        random one when not set
	 * @param \Closure(): ParseBudget|null $budgetFactory the budget of the parse
	 */
	public function __construct(
		private readonly MarkdownParser $parser = new MarkdownParser(),
		?\Closure $clientIdOf = null,
		?\Closure $budgetFactory = null,
	)
	{
		$this->clientIdOf = $clientIdOf ?? static fn(Doc $doc): int => $doc->generateUnusedClientId();
		$this->budgetFactory = $budgetFactory ?? static fn(): ParseBudget => new ParseBudget();
	}

	/**
	 * An empty text gives a document of one empty paragraph, as in the editor.
	 *
	 * @throws DocumentContentTooLargeException the text is longer than a document may be
	 * @throws MarkdownTooComplexException the parse of the text goes over its budget
	 * @throws CrdtException
	 * @throws InvalidTreeException
	 */
	public function build(string $markdown): GenesisState
	{
		if (strlen($markdown) > ParseBudget::MAX_BYTES)
		{
			throw new DocumentContentTooLargeException(
				DocumentContentTooLargeException::REASON_MARKDOWN_BYTES,
				ParseBudget::MAX_BYTES,
			);
		}

		$parsed = $this->parser->parse($markdown, ($this->budgetFactory)());
		$blocks = array_values($parsed->document['content'] ?? []);

		$doc = new Doc();
		$doc->setClientId(($this->clientIdOf)($doc));
		$fragment = $doc->getXmlFragment(ProseMirrorProjector::FRAGMENT);
		$update = $doc->transact(static function () use ($fragment, $blocks): void
		{
			ProseMirrorWriter::replaceChildrenIn($fragment, 0, 0, $blocks);
		});

		// The state of the writing document is in the form the writer left it in, a stored state is in the normal
		// form: the one the compaction of the browser and of the server writes.
		$state = Compaction::compact('', $update === null ? [] : [base64_encode($update)])->state;

		return new GenesisState(base64_encode($state), $parsed->warnings);
	}
}
