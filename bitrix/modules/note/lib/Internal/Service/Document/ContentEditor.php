<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Document;

use Bitrix\Note\Internal\Collaboration\Content\DocumentSchema;
use Bitrix\Note\Internal\Collaboration\Content\Edit\BlockDiff;
use Bitrix\Note\Internal\Collaboration\Content\Edit\BlockEdit;
use Bitrix\Note\Internal\Collaboration\Content\Edit\BlockLayout;
use Bitrix\Note\Internal\Collaboration\Content\Edit\EditSet;
use Bitrix\Note\Internal\Collaboration\Content\Edit\EditWarning;
use Bitrix\Note\Internal\Collaboration\Content\Edit\Exception\EditException;
use Bitrix\Note\Internal\Collaboration\Content\Edit\Exception\InvalidEditException;
use Bitrix\Note\Internal\Collaboration\Content\Edit\Exception\UnsupportedBlockException;
use Bitrix\Note\Internal\Collaboration\Content\Edit\MarkdownBlockSource;
use Bitrix\Note\Internal\Collaboration\Content\Edit\Planner;
use Bitrix\Note\Internal\Collaboration\Content\Edit\ProseMirrorMarkdownBlockParser;
use Bitrix\Note\Internal\Collaboration\Content\InvalidTreeException;
use Bitrix\Note\Internal\Collaboration\Content\LosslessCheck;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser\ParseBudget;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\Renderer;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\RenderTooLargeException;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\RenderResult;
use Bitrix\Note\Internal\Collaboration\Content\ProjectionResult;
use Bitrix\Note\Internal\Collaboration\Content\ProseMirrorProjector;
use Bitrix\Note\Internal\Collaboration\Content\ProseMirrorWriter;
use Bitrix\Note\Internal\Collaboration\Crdt\Doc;
use Bitrix\Note\Internal\Collaboration\Crdt\MemoryExhaustedException;
use Bitrix\Note\Internal\Exceptions\DocumentContentTooLargeException;
use Bitrix\Note\Internal\Exceptions\DocumentContentUnreadableException;

/**
 * An edit by content of a document held in memory: the plan of the edits, the parse of their markdown, one
 * transaction of the document and the update it gives. Rights, locks and the database are the caller's.
 *
 * Every block edit of the plan is parsed into new blocks, and the new blocks are compared with the old ones of its
 * range by their markdown ({@see BlockDiff}): a block that comes out the same stays the element it was, so the
 * co-authors keep their place in it and a block the markdown does not hold in full is not rebuilt. A block that is
 * not lossless may stay or go, but not be replaced by something else.
 */
final class ContentEditor
{
	/** @var \Closure(Doc): int */
	private readonly \Closure $clientIdOf;

	/**
	 * @param \Closure(Doc): int|null $clientIdOf the client id of the transaction of an edit; a random one the
	 *        document has not seen when not set
	 */
	public function __construct(
		private readonly MarkdownBlockSource $source = new ProseMirrorMarkdownBlockParser(),
		private readonly LosslessCheck $losslessCheck = new LosslessCheck(),
		private readonly Renderer $renderer = new Renderer(),
		?\Closure $clientIdOf = null,
	)
	{
		$this->clientIdOf = $clientIdOf ?? static fn(Doc $doc): int => $doc->generateUnusedClientId();
	}

	/**
	 * @param \Closure(list<array<string, mixed>>): \Closure|null $fileRefusal gets the blocks a block edit takes
	 *        out and gives the check of the files its text refers to: the ids it may not put in the document
	 *        ({@see ContentEditFileGate::refusalFor()}); null puts no file under a check
	 * @param \Closure(list<array<string, mixed>>, list<array<string, mixed>>): list<array<string, mixed>>|null
	 *        $adoptFiles gets the blocks a block edit takes out and the blocks it puts in, gives the latter with the
	 *        files of other documents replaced by their copies ({@see ContentEditFileAdoption::adopter()})
	 * @throws EditException the index of the edit is in the context when the failure belongs to one; the document
	 *         may be left half-changed then and is not to be used any more
	 * @throws DocumentContentTooLargeException the markdown of the document does not render within the limits
	 * @throws MemoryExhaustedException the work needs more memory than the process has left
	 */
	public function edit(
		Doc $doc,
		EditSet $set,
		?\Closure $fileRefusal = null,
		?\Closure $adoptFiles = null,
	): ContentEditOutcome
	{
		$schema = DocumentSchema::instance();
		$projection = ProseMirrorProjector::project($doc, $schema);
		$rendered = $this->renderDocument($projection->document);
		$layout = BlockLayout::fromRenderResult(
			$rendered,
			$this->losslessCheck->blockVerifier($projection->document, $rendered),
		);

		$plan = (new Planner($this->source))->plan($layout, $set);
		$parsed = [];
		$warnings = [];
		$blockCount = $layout->getBlockCount();
		foreach (array_reverse($plan->getEdits()) as $edit)
		{
			$replaced = array_slice(
				$projection->document['content'] ?? [],
				$edit->fromIndex,
				$edit->toIndex - $edit->fromIndex,
			);
			[$blocks, $editWarnings] = $this->parse($edit, $fileRefusal === null ? null : $fileRefusal($replaced));
			if ($adoptFiles !== null && $blocks !== [])
			{
				$blocks = $adoptFiles($replaced, $blocks);
			}
			$parsed[] = [$edit, $blocks];
			$warnings = [...$warnings, ...$editWarnings];
			$blockCount += count($blocks) - ($edit->toIndex - $edit->fromIndex);
		}
		if ($parsed !== [] && $blockCount === 0)
		{
			// a document is never left without blocks: the editor holds an empty paragraph then, and so does the server
			$parsed[0][1] = [['type' => 'paragraph']];
		}
		usort(
			$warnings,
			static fn(EditWarning $a, EditWarning $b): int => ($a->editIndex ?? -1) <=> ($b->editIndex ?? -1),
		);

		$hunks = [];
		foreach ($parsed as [$edit, $blocks])
		{
			$hunks = [...$hunks, ...$this->hunks($layout, $edit, $blocks)];
		}

		if ($hunks === [])
		{
			return new ContentEditOutcome(
				null,
				$this->losslessCheck->verify($projection->document, $rendered),
				$warnings,
			);
		}

		// The document as it was takes as much memory as the edited one is about to: it goes before that comes.
		unset($rendered, $layout, $plan, $parsed);
		$changedBlocks = self::changedBlocks($hunks);
		$patch = $this->apply($doc, $projection, $hunks);
		unset($projection, $hunks);
		if ($patch === null)
		{
			// the transaction changed nothing: the document is the one that was read
			return new ContentEditOutcome(null, $this->describe($doc), $warnings);
		}

		$document = ProseMirrorProjector::project($doc, $schema)->document;
		$render = $this->renderEdited($document);
		if (strlen($render->markdown) > ParseBudget::MAX_BYTES)
		{
			throw InvalidEditException::markdownTooLarge(ParseBudget::MAX_BYTES);
		}

		return new ContentEditOutcome(
			base64_encode($patch),
			$this->losslessCheck->verify($document, $render),
			$warnings,
			$changedBlocks,
		);
	}

	/**
	 * The hunks in the coordinates of the document after the edit: every one moves by what the ones before it
	 * added or took away.
	 *
	 * @param list<array{from: int, to: int, nodes: list<array<string, mixed>>, editIndex: ?int}> $hunks
	 * @return list<array{index: int, count: int, removed: int}>
	 */
	private static function changedBlocks(array $hunks): array
	{
		usort($hunks, static fn(array $a, array $b): int => $a['from'] <=> $b['from']);

		$result = [];
		$shift = 0;
		foreach ($hunks as $hunk)
		{
			$count = count($hunk['nodes']);
			$removed = $hunk['to'] - $hunk['from'];
			$result[] = ['index' => $hunk['from'] + $shift, 'count' => $count, 'removed' => $removed];
			$shift += $count - $removed;
		}

		return $result;
	}

	/**
	 * The markdown of the document as it is now and the final verdict about every block of it.
	 *
	 * @throws DocumentContentUnreadableException
	 * @throws DocumentContentTooLargeException the markdown of the document does not render within the limits
	 * @throws MemoryExhaustedException the work needs more memory than the process has left
	 */
	public function describe(Doc $doc): RenderResult
	{
		try
		{
			$projection = ProseMirrorProjector::project($doc, DocumentSchema::instance());
		}
		catch (InvalidTreeException $exception)
		{
			// the rows a writer has caught up with are as foreign as the state it read
			throw new DocumentContentUnreadableException('The Yjs state of the document cannot be read', 0, $exception);
		}

		return $this->losslessCheck->verify($projection->document, $this->renderDocument($projection->document));
	}

	/**
	 * The markdown of the document as it was before the edit.
	 *
	 * @param array<string, mixed> $document
	 * @throws DocumentContentTooLargeException
	 */
	private function renderDocument(array $document): RenderResult
	{
		try
		{
			return $this->renderer->render($document);
		}
		catch (RenderTooLargeException $exception)
		{
			throw new DocumentContentTooLargeException(
				DocumentContentTooLargeException::REASON_MARKDOWN_BYTES,
				$exception->getLimit(),
			);
		}
	}

	/**
	 * The markdown of what the edit makes: it is refused the way a result longer than the parser reads is.
	 *
	 * @param array<string, mixed> $document
	 * @throws InvalidEditException
	 */
	private function renderEdited(array $document): RenderResult
	{
		try
		{
			return $this->renderer->render($document);
		}
		catch (RenderTooLargeException)
		{
			throw InvalidEditException::markdownTooLarge(ParseBudget::MAX_BYTES);
		}
	}

	/**
	 * @param \Closure|null $refuseFiles {@see ContentEditFileGate::refusalFor()}
	 * @return array{0: list<array<string, mixed>>, 1: list<EditWarning>}
	 */
	private function parse(BlockEdit $edit, ?\Closure $refuseFiles): array
	{
		if ($edit->markdown === '')
		{
			return [[], []];
		}

		$editIndex = $edit->getFirstEditIndex();
		try
		{
			$parsed = $this->source->parse($edit->markdown, $refuseFiles);
		}
		catch (EditException $e)
		{
			throw $editIndex === null ? $e : $e->withEditIndex($editIndex);
		}

		return [
			$parsed->blocks,
			array_map(
				static fn(EditWarning $warning): EditWarning => $warning->withEditIndex($editIndex),
				$parsed->warnings,
			),
		];
	}

	/**
	 * The changes of the blocks of one block edit: the range of the old blocks in the document and the nodes
	 * that take its place.
	 *
	 * @param list<array<string, mixed>> $blocks the new blocks of the range
	 * @return list<array{from: int, to: int, nodes: list<array<string, mixed>>, editIndex: ?int}> in the order of
	 *         the document
	 * @throws UnsupportedBlockException a block that is not lossless would be replaced by something else
	 */
	private function hunks(BlockLayout $layout, BlockEdit $edit, array $blocks): array
	{
		$old = [];
		for ($index = $edit->fromIndex; $index < $edit->toIndex; $index++)
		{
			$old[] = $layout->getBlocksMarkdown($index, $index + 1);
		}
		$new = [];
		if ($blocks !== [])
		{
			$rendered = $this->renderEdited(['type' => 'doc', 'content' => $blocks]);
			foreach ($rendered->blocks as $span)
			{
				$new[] = substr($rendered->markdown, $span->start, $span->end - $span->start);
			}
		}

		$result = [];
		foreach ((new BlockDiff())->diff($old, $new) as $hunk)
		{
			$from = $edit->fromIndex + $hunk->oldFrom;
			$to = $edit->fromIndex + $hunk->oldTo;
			if ($hunk->newTo > $hunk->newFrom)
			{
				for ($index = $from; $index < $to; $index++)
				{
					if (!$layout->isLossless($index))
					{
						$exception = UnsupportedBlockException::create($layout->blocks[$index]->nodeType, $index);

						throw $edit->getFirstEditIndex() === null
							? $exception
							: $exception->withEditIndex($edit->getFirstEditIndex());
					}
				}
			}

			$result[] = [
				'from' => $from,
				'to' => $to,
				'nodes' => array_slice($blocks, $hunk->newFrom, $hunk->newTo - $hunk->newFrom),
				'editIndex' => $edit->getFirstEditIndex(),
			];
		}

		return $result;
	}

	/**
	 * All the hunks in one transaction of the document under a client id nobody has used, from the end of the
	 * document to its start, so the indexes of the projection stay valid.
	 *
	 * @param list<array{from: int, to: int, nodes: list<array<string, mixed>>, editIndex: ?int}> $hunks
	 * @return string|null binary update, null when nothing changed
	 * @throws InvalidEditException the new blocks do not fit the schema of the document
	 */
	private function apply(Doc $doc, ProjectionResult $projection, array $hunks): ?string
	{
		$fragment = $doc->getXmlFragment(ProseMirrorProjector::FRAGMENT);
		$childCount = count($fragment->toArray());
		$doc->setClientId(($this->clientIdOf)($doc));

		return $doc->transact(static function () use ($fragment, $projection, $hunks, $childCount): void
		{
			foreach (array_reverse($hunks) as $hunk)
			{
				[$from, $to] = $projection->yRange($hunk['from'], $hunk['to'], $childCount);
				try
				{
					ProseMirrorWriter::replaceChildrenIn($fragment, $from, $to, $hunk['nodes']);
				}
				catch (InvalidTreeException $e)
				{
					$exception = InvalidEditException::invalidTree($e);

					throw $hunk['editIndex'] === null ? $exception : $exception->withEditIndex($hunk['editIndex']);
				}
			}
		});
	}
}
