<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit;

use Bitrix\Note\Internal\Collaboration\Content\CanonicalJson;
use Bitrix\Note\Internal\Collaboration\Crdt\MemoryExhaustedException;

/**
 * Keeps an edit from creating blocks that the markdown cannot tell apart.
 *
 * The document is stored as blocks and read back as markdown, where two lists that are only a blank line apart
 * are one list. An edit that puts a list next to a list (an insert after a list, a delete of the paragraph
 * between two lists) would leave two Yjs lists that the markdown reads as one, and both would stop reading back
 * as themselves. So when the markdown of a neighbour glued to the edge of the new text does not parse as the two
 * of them apart, the edit takes the neighbour in: its range grows and the replacement is the parse of the glued
 * text, which is one list. A neighbour that is not lossless is left alone, nothing can be rewritten from its
 * markdown.
 */
final class BoundaryStabilizer
{
	private const SEPARATOR = "\n\n";
	private const MERGING_TYPES = ['bulletList', 'orderedList', 'taskList'];

	/** @var array<string, list<array<string, mixed>>> */
	private array $parsed = [];

	public function __construct(private readonly MarkdownBlockSource $source)
	{
	}

	public function stabilize(BlockLayout $layout, BlockEdit $edit): BlockEdit
	{
		if (
			!self::canMerge($layout, $edit->fromIndex - 1)
			&& !self::canMerge($layout, $edit->toIndex)
		)
		{
			return $edit;
		}

		try
		{
			return $this->grow($layout, $edit);
		}
		catch (MemoryExhaustedException $exception)
		{
			throw $exception;
		}
		catch (\Exception)
		{
			// Whatever is wrong with the text, the caller parses it again and reports it in its own way.
			return $edit;
		}
	}

	private function grow(BlockLayout $layout, BlockEdit $edit): BlockEdit
	{
		$from = $edit->fromIndex;
		$to = $edit->toIndex;
		// blank lines at the edges of the text are empty paragraphs and stay where they are in the glued text
		$text = $edit->markdown;

		do
		{
			$grown = false;

			if (self::canMerge($layout, $from - 1))
			{
				$neighbour = $layout->getBlocksMarkdown($from - 1, $from);
				if ($this->readsAsOne($neighbour, $text))
				{
					$from--;
					$text = self::glue($neighbour, $text);
					$grown = true;
				}
			}

			if (self::canMerge($layout, $to))
			{
				$neighbour = $layout->getBlocksMarkdown($to, $to + 1);
				if ($this->readsAsOne($text, $neighbour))
				{
					$to++;
					$text = self::glue($text, $neighbour);
					$grown = true;
				}
			}

			// Nothing is left between the neighbours: they become adjacent.
			if (
				!$grown
				&& $this->parse($text) === []
				&& self::canMerge($layout, $from - 1)
				&& self::canMerge($layout, $to)
			)
			{
				$left = $layout->getBlocksMarkdown($from - 1, $from);
				$right = $layout->getBlocksMarkdown($to, $to + 1);
				if ($this->readsAsOne($left, $right))
				{
					$from--;
					$to++;
					$text = self::glue($left, $right);
					$grown = true;
				}
			}
		}
		while ($grown);

		if ($from === $edit->fromIndex && $to === $edit->toIndex)
		{
			return $edit;
		}

		return $edit->withRange($from, $to, $text);
	}

	private static function canMerge(BlockLayout $layout, int $index): bool
	{
		$block = $layout->blocks[$index] ?? null;

		return $block !== null
			&& in_array($block->nodeType, self::MERGING_TYPES, true)
			&& $layout->isLossless($index);
	}

	private static function glue(string $first, string $second): string
	{
		return $first . self::SEPARATOR . $second;
	}

	/**
	 * Whether the parse of the two texts one after another is not the parse of each of them.
	 */
	private function readsAsOne(string $first, string $second): bool
	{
		if (trim($first, " \t\r\n") === '' || trim($second, " \t\r\n") === '')
		{
			return false;
		}

		$apart = array_merge($this->parse($first), $this->parse($second));
		$glued = $this->parse($first . self::SEPARATOR . $second);

		return CanonicalJson::encode($apart) !== CanonicalJson::encode($glued);
	}

	/**
	 * @return list<array<string, mixed>>
	 */
	private function parse(string $markdown): array
	{
		if (trim($markdown, " \t\r\n") === '')
		{
			return [];
		}

		return $this->parsed[$markdown] ??= $this->source->parse($markdown)->blocks;
	}
}
