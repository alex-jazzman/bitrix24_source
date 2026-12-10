<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown;

use Bitrix\Note\Internal\Collaboration\Content\DocumentSchema;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\Writer\NodeWriter;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\Writer\RenderBudget;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\Writer\Whitespace;
use Bitrix\Note\Internal\Collaboration\Crdt\MemoryGuard;

/**
 * ProseMirror JSON of a document to markdown, byte for byte what the client serializer
 * (`@tiptap/markdown` with the extensions of `note.editor`) writes for the same document.
 *
 * The tree is first brought to the shape the editor holds (see {@see DocumentSchema::normalizeTree()}),
 * so sparse attributes, unordered marks and split text nodes give the same markdown as in the
 * editor. Offsets are in bytes. A top-level block is an element of `doc.content`.
 *
 * Nodes and marks outside the core are rendered by the client rule when there is one (an inline
 * image, a video embed) and as an empty string otherwise; either way the block is reported as not
 * lossless. So is a block whose markdown drops an attribute with a non-default value or holds text the
 * parser reads as another construct ({@see LossReason}); the reasons are listed per block. What can be
 * seen in the tree is decided here, the rest is left to a round trip through the parser, which refines
 * the verdict with {@see RenderResult::withBlockLossless()}.
 */
final class Renderer
{
	/**
	 * The most the MARKDOWN column of a document (mediumtext) holds: a longer text is one the document cannot keep.
	 */
	public const MAX_BYTES = 16_777_215;

	private const BLOCK_SEPARATOR = "\n\n";

	/**
	 * @param int $maxBytes the longest markdown the render writes and the most of finished text it holds at once
	 *        ({@see Writer\RenderBudget}), {@see RenderTooLargeException} past it
	 */
	public function __construct(
		private readonly ?DocumentSchema $schema = null,
		private readonly int $maxBytes = self::MAX_BYTES,
	)
	{
	}

	/**
	 * @param array<string, mixed> $docJson ProseMirror JSON of the document
	 * @throws RenderTooLargeException
	 */
	public function render(array $docJson): RenderResult
	{
		$schema = $this->schema ?? DocumentSchema::instance();
		$doc = $schema->normalizeTree($docJson);
		$budget = new RenderBudget($this->maxBytes);
		$writer = new NodeWriter($schema, $budget);

		$texts = [];
		$types = [];
		$losses = [];
		$afterEmptyParagraph = false;
		foreach (array_values($doc['content'] ?? []) as $index => $block)
		{
			MemoryGuard::beforeAppend(count($texts));
			$writer->beginBlock();
			$texts[] = $text = $writer->writeBlock($block, $afterEmptyParagraph);
			$budget->hold(($index > 0 ? strlen(self::BLOCK_SEPARATOR) : 0) + strlen($text));
			$types[] = (string)$block['type'];
			$losses[] = $writer->endBlock();
			$afterEmptyParagraph = $block['type'] === 'paragraph' && ($block['content'] ?? []) === [];
		}

		$markdown = implode(self::BLOCK_SEPARATOR, $texts);
		$isEmpty = $this->showsNothing($markdown);

		$blocks = [];
		$opaque = [];
		$offset = 0;
		foreach ($texts as $index => $text)
		{
			$start = $isEmpty ? 0 : $offset;
			$end = $isEmpty ? 0 : $offset + strlen($text);
			$offset = $end + strlen(self::BLOCK_SEPARATOR);

			MemoryGuard::beforeAppend(count($blocks));
			$blocks[] = new BlockSpan($index, $types[$index], $start, $end, $losses[$index] === []);
			if ($losses[$index] !== [])
			{
				$opaque[] = new OpaqueBlock($index, $types[$index], $losses[$index]);
			}
		}

		return new RenderResult($isEmpty ? '' : $markdown, $blocks, $opaque === [], $opaque);
	}

	/**
	 * A document that shows nothing is written as an empty string: what is left after dropping the whitespace,
	 * the `&nbsp;` entities (how a run of empty paragraphs is written) and the no-break spaces is blank.
	 */
	private function showsNothing(string $markdown): bool
	{
		return Whitespace::isBlank(str_replace(['&nbsp;', "\u{00A0}"], '', $markdown));
	}
}
