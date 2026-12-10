<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content;

use Bitrix\Note\Internal\Collaboration\Content\Markdown\LossReason;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser\MarkdownParser;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser\MarkdownTooComplexException;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser\ParseBudget;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\RenderResult;

/**
 * The final verdict about a top-level block: does the markdown of the block read back as the same block.
 *
 * An edit builds a block again from its markdown, so what the parser does not give back would be changed by the
 * edit without anyone asking (a disk attachment keeps only its file id, a space at the edge of a mark moves out of
 * it). The renderer reports what it can see in the tree; here the markdown of a block is parsed and compared with
 * the block. Both are compared in the form the markdown can carry: an attribute set to null gets its default, a
 * transient attribute (a resolved file name, a mention label) is state the editor fills in again and is left out.
 *
 * - a block with a reason the renderer states for sure (a node outside the core, an attribute the markdown
 *   drops, a value that is written as nothing) stays as the renderer told and is not parsed: the round trip
 *   cannot bring back what the markdown does not hold. The width of a table column is not such a reason, it only
 *   describes how the table looks ({@see LossReason::isPresentational()}), and it is left out of the comparison;
 * - `AMBIGUOUS_TEXT` is only a hint that a text may read as another construct: a block that comes back as itself
 *   is lossless and the hint goes away;
 * - any other block is lossless only if it comes back as itself, else it gets `ROUNDTRIP_MISMATCH`. A text that
 *   parses to two blocks or to none is a mismatch, and so are two lists of one kind next to each other that the
 *   parser reads as one.
 *
 * Every parse has a budget of its own; a block that goes over it is not lossless, with `ROUNDTRIP_SKIPPED`: it is
 * better to refuse an edit than to change data. The verdict is a property of the block and does not depend on the
 * time the check takes or on the other blocks, except for a list next to a list.
 */
final class LosslessCheck
{
	private const LIST_TYPES = ['bulletList', 'orderedList', 'taskList'];
	private const CELL_TYPES = ['tableCell', 'tableHeader'];

	/** The verdict of the renderer stands, the block is not parsed. */
	private const FIRM = '';

	/** @var \Closure(): ParseBudget */
	private readonly \Closure $budgetFactory;

	/**
	 * @param \Closure(): ParseBudget|null $budgetFactory a budget for every parse; the default limits when not set
	 */
	public function __construct(
		private readonly MarkdownParser $parser = new MarkdownParser(),
		?\Closure $budgetFactory = null,
	)
	{
		$this->budgetFactory = $budgetFactory ?? static fn(): ParseBudget => new ParseBudget();
	}

	/**
	 * The render with the verdict of every block.
	 *
	 * @param array<string, mixed> $pmDocument the document the markdown was rendered from
	 * @param RenderResult $render what {@see Markdown\Renderer} made of it
	 */
	public function verify(array $pmDocument, RenderResult $render): RenderResult
	{
		[$verdict, $ownVerdict] = $this->verdicts($pmDocument, $render);
		// every block on its own first: a pair of lists is parsed only after both of them read back alone
		foreach (array_keys($render->blocks) as $index)
		{
			$ownVerdict($index);
		}
		$verdicts = [];
		foreach (array_keys($render->blocks) as $index)
		{
			$reason = $verdict($index);
			if ($reason !== self::FIRM)
			{
				$verdicts[$index] = $reason === null ? [] : [$reason];
			}
		}

		return $render->withBlockVerdicts($verdicts);
	}

	/**
	 * The verdict about one block at a time, for the blocks an edit touches ({@see Edit\BlockLayout}): every block
	 * is checked once, when it is asked about.
	 *
	 * @param array<string, mixed> $pmDocument
	 * @return \Closure(int): bool
	 */
	public function blockVerifier(array $pmDocument, RenderResult $render): \Closure
	{
		[$verdict] = $this->verdicts($pmDocument, $render);
		$blocks = $render->blocks;

		return static fn(int $index): bool => ($reason = $verdict($index)) === self::FIRM
			? $blocks[$index]->lossless
			: $reason === null
		;
	}

	/**
	 * @param array<string, mixed> $pmDocument
	 * @return array{0: \Closure(int): ?string, 1: \Closure(int): ?string} the final verdict and the verdict of the
	 *         block alone: FIRM, null for a block that reads back as itself, else the reason it does not
	 */
	private function verdicts(array $pmDocument, RenderResult $render): array
	{
		$schema = DocumentSchema::instance();
		[$blockCount, $blockAt] = self::comparableBlocks($schema, $pmDocument);

		$firm = [];
		foreach ($render->opaqueBlocks as $opaque)
		{
			if (self::holdsFirmReason($opaque->reasons))
			{
				$firm[$opaque->index] = true;
			}
		}

		$overall = null;
		if ($blockCount !== count($render->blocks))
		{
			$overall = LossReason::ROUNDTRIP_SKIPPED;
		}
		elseif ($render->markdown === '' && $blockCount > 1)
		{
			// Several blocks written as nothing cannot be told apart in the markdown, so no edit of them is safe.
			$overall = LossReason::ROUNDTRIP_MISMATCH;
		}

		/** @var array<int, ?string> $own */
		$own = [];
		/** @var array<int, ?string> $apart the pair of the block and the next one */
		$apart = [];

		$ownVerdict = function (int $index) use (&$own, $firm, $overall, $blockAt, $render, $schema): ?string
		{
			if (isset($firm[$index]))
			{
				return self::FIRM;
			}
			if ($overall !== null)
			{
				return $overall;
			}
			if (!array_key_exists($index, $own))
			{
				$own[$index] = $this->check(fn(): bool => $this->readsBackAsItself(
					$schema,
					static fn(): array => $blockAt($index),
					self::textOf($render, $index),
				));
			}

			return $own[$index];
		};
		$pairVerdict = function (int $index) use (&$apart, $render, $schema): ?string
		{
			if (!self::areLists($render, $index, $index + 1))
			{
				return null;
			}
			if (!array_key_exists($index, $apart))
			{
				$apart[$index] = $this->check(fn(): bool => $this->staysApartFromNext($schema, $render, $index));
			}

			return $apart[$index];
		};

		$verdict = static function (int $index) use ($ownVerdict, $pairVerdict): ?string
		{
			$reason = $ownVerdict($index);
			if ($reason !== null)
			{
				return $reason;
			}

			return $pairVerdict($index - 1) ?? $pairVerdict($index);
		};

		return [$verdict, $ownVerdict];
	}

	/**
	 * @param \Closure(): bool $comparison
	 */
	private function check(\Closure $comparison): ?string
	{
		try
		{
			return $comparison() ? null : LossReason::ROUNDTRIP_MISMATCH;
		}
		catch (MarkdownTooComplexException)
		{
			return LossReason::ROUNDTRIP_SKIPPED;
		}
	}

	private static function areLists(RenderResult $render, int $first, int $second): bool
	{
		return
			$first >= 0
			&& $second < count($render->blocks)
			&& in_array($render->blocks[$first]->nodeType, self::LIST_TYPES, true)
			&& in_array($render->blocks[$second]->nodeType, self::LIST_TYPES, true)
		;
	}

	/**
	 * The parser reads two lists of one kind that are only a blank line apart as one list, so neither of them
	 * comes back as the block it was.
	 *
	 * @throws MarkdownTooComplexException
	 */
	private function staysApartFromNext(DocumentSchema $schema, RenderResult $render, int $index): bool
	{
		$text = self::textOf($render, $index) . "\n\n" . self::textOf($render, $index + 1);
		ParseBudget::assertSize($text);
		$budget = ($this->budgetFactory)();
		$parsed = $this->parser->parse($text, $budget)->document;
		// Normalizing copies the whole tree.
		$budget->assertMemory(2.0);

		return count($schema->normalizeTree($parsed)['content'] ?? []) === 2;
	}

	/**
	 * @param \Closure(): array<string, mixed> $block the block in the form the schema gives it, made once the parse
	 *        has kept within its budget
	 * @throws MarkdownTooComplexException
	 */
	private function readsBackAsItself(DocumentSchema $schema, \Closure $block, string $text): bool
	{
		ParseBudget::assertSize($text);
		$budget = ($this->budgetFactory)();
		$parsed = $this->parser->parse($text, $budget)->document;
		// The comparison copies the whole tree, and the parse is part of the budget until then.
		$budget->assertMemory(2.0);
		$restored = array_values(self::comparable($schema, $parsed)['content'] ?? []);
		unset($parsed);
		if (count($restored) !== 1)
		{
			return false;
		}

		try
		{
			return
				CanonicalJson::encode(self::withoutPresentational($restored[0]))
				=== CanonicalJson::encode(self::withoutPresentational($block()))
			;
		}
		catch (\JsonException)
		{
			return false;
		}
	}

	private static function textOf(RenderResult $render, int $index): string
	{
		$span = $render->blocks[$index];

		return substr($render->markdown, $span->start, $span->end - $span->start);
	}

	/**
	 * @param list<string> $reasons
	 */
	private static function holdsFirmReason(array $reasons): bool
	{
		foreach ($reasons as $reason)
		{
			if (!str_starts_with($reason, LossReason::AMBIGUOUS_TEXT) && !LossReason::isPresentational($reason))
			{
				return true;
			}
		}

		return false;
	}

	/**
	 * The top-level blocks of the document in the form they are compared in. When every top-level node is a block,
	 * the normalization of the document is that of each block on its own, so a block is normalized when it is
	 * checked and a copy of the whole document is not held next to it.
	 *
	 * @param array<string, mixed> $pmDocument
	 * @return array{0: int, 1: \Closure(int): array<string, mixed>} the number of blocks and the block at an index
	 */
	private static function comparableBlocks(DocumentSchema $schema, array $pmDocument): array
	{
		$content = is_array($pmDocument['content'] ?? null) ? array_values($pmDocument['content']) : [];
		foreach ($content as $node)
		{
			if (!is_array($node) || !is_string($node['type'] ?? null) || in_array($node['type'], ['', 'text'], true))
			{
				// the normalization drops such a node or joins texts, the blocks are known only all at once
				$blocks = array_values(self::comparable($schema, $pmDocument)['content'] ?? []);

				return [count($blocks), static fn(int $index): array => $blocks[$index]];
			}
		}

		return [count($content), static fn(int $index): array => self::comparable($schema, $content[$index])];
	}

	/**
	 * @param array<string, mixed> $node
	 * @return array<string, mixed>
	 */
	private static function comparable(DocumentSchema $schema, array $node): array
	{
		return $schema->normalizeTree(self::withoutUncarried($schema, $node));
	}

	/**
	 * @param array<string, mixed> $node
	 * @return array<string, mixed>
	 */
	private static function withoutUncarried(DocumentSchema $schema, array $node): array
	{
		if (is_array($node['attrs'] ?? null))
		{
			$specs = $schema->getNodeSpec((string)($node['type'] ?? ''))?->attrs ?? [];
			$node['attrs'] = self::carriedAttrs($specs, $node['attrs']);
		}
		if (is_array($node['marks'] ?? null))
		{
			foreach ($node['marks'] as $i => $mark)
			{
				if (is_array($mark['attrs'] ?? null))
				{
					$specs = $schema->getMarkSpec((string)($mark['type'] ?? ''))?->attrs ?? [];
					$node['marks'][$i]['attrs'] = self::carriedAttrs($specs, $mark['attrs']);
				}
			}
		}
		if (is_array($node['content'] ?? null))
		{
			foreach ($node['content'] as $i => $child)
			{
				$node['content'][$i] = is_array($child) ? self::withoutUncarried($schema, $child) : $child;
			}
		}

		return $node;
	}

	/**
	 * @param array<string, AttrSpec> $specs
	 * @param array<string, mixed> $attrs
	 * @return array<string, mixed>
	 */
	private static function carriedAttrs(array $specs, array $attrs): array
	{
		return array_filter(
			$attrs,
			static fn(mixed $value, string|int $name): bool => $value !== null && !($specs[$name]->transient ?? false),
			ARRAY_FILTER_USE_BOTH,
		);
	}

	/**
	 * The node without the attributes that only describe how it looks: the widths of the columns of a table.
	 * The editor writes them itself, the markdown cannot hold them, so a block is compared without them.
	 *
	 * @param array<string, mixed> $node
	 * @return array<string, mixed>
	 */
	private static function withoutPresentational(array $node): array
	{
		if (
			in_array($node['type'] ?? null, self::CELL_TYPES, true)
			&& is_array($node['attrs'] ?? null)
			&& array_key_exists('colwidth', $node['attrs'])
		)
		{
			unset($node['attrs']['colwidth']);
			if ($node['attrs'] === [])
			{
				unset($node['attrs']);
			}
		}

		if (isset($node['content']) && is_array($node['content']))
		{
			$node['content'] = array_map(self::withoutPresentational(...), $node['content']);
		}

		return $node;
	}
}
