<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit;

use Bitrix\Note\Internal\Collaboration\Content\CanonicalJson;
use Bitrix\Note\Internal\Collaboration\Content\Edit\Exception\EditException;
use Bitrix\Note\Internal\Collaboration\Content\Edit\Exception\EditsOverlapException;
use Bitrix\Note\Internal\Collaboration\Content\Edit\Exception\InvalidEditException;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\BlockSpan;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser\ParseBudget;
use Bitrix\Note\Internal\Collaboration\Crdt\MemoryExhaustedException;

/**
 * Turns the edits of a request into block edits of one snapshot of the document.
 *
 * Every match covers whole top-level blocks; the matches whose blocks are the same or next to each other become one
 * block edit with several splices, so two edits in two items of a list change the list once. A block edit that
 * would leave two lists side by side takes the neighbour in ({@see BoundaryStabilizer}); the grown edits that meet
 * are joined again until none of them meets another.
 */
final class Planner
{
	private const SEPARATOR = "\n\n";

	private readonly MarkdownBlockSource $source;
	private readonly BoundaryStabilizer $stabilizer;

	/** @var array<string, list<array<string, mixed>>> */
	private array $parsed = [];

	public function __construct(?MarkdownBlockSource $source = null)
	{
		$this->source = $source ?? new ProseMirrorMarkdownBlockParser();
		$this->stabilizer = new BoundaryStabilizer($this->source);
	}

	/**
	 * @throws EditException with the index of the edit that failed
	 */
	public function plan(BlockLayout $layout, EditSet $set): EditPlan
	{
		if ($set->isWholeText())
		{
			return new EditPlan($this->wholeTextEdits($layout, (string)$set->getMarkdown()));
		}

		$matches = $this->findMatches($layout, $set->getEdits());
		$groups = self::groupByBlocks($matches);

		do
		{
			$edits = [];
			foreach ($groups as $group)
			{
				$edits[] = $this->stabilizer->stabilize($layout, self::toBlockEdit($layout, $group));
			}
			$joined = self::joinMeeting($groups, $edits);
			$changed = count($joined) !== count($groups);
			$groups = $joined;
		}
		while ($changed);

		return new EditPlan(array_reverse($edits));
	}

	/**
	 * The new text of the whole document as the changes of the blocks it does not keep, in reverse order.
	 *
	 * The blocks the new text starts and ends with as they are, apart from the change by a blank line, stay in place
	 * and are not parsed again: their parse in the context of the whole text may differ from what they hold (an
	 * empty paragraph after an attachment, a block that is not lossless), and a block the text keeps must stay
	 * what it was. So do the blocks between them that are not lossless and that the text still has in the same
	 * order, apart by blank lines: parsed again, they would not be what they are. The text between the kept blocks
	 * is parsed apart, like the text of an edit. Blank lines are content there: every blank line past the one that
	 * parts two blocks is an empty paragraph, and a change of blank lines alone is read in the context of its
	 * neighbours ({@see blankEdit}).
	 *
	 * @return list<BlockEdit>
	 */
	private function wholeTextEdits(BlockLayout $layout, string $markdown): array
	{
		$old = $layout->markdown;
		$count = $layout->getBlockCount();
		// a line feed at the end of a file does not change what the text reads as
		if ($markdown === $old || $markdown === $old . "\n")
		{
			return [];
		}
		if ($old === '')
		{
			// a document that shows nothing has no text to keep its blocks by
			return [new BlockEdit(0, $count, $markdown)];
		}

		$oldLength = strlen($old);
		$newLength = strlen($markdown);
		$sameStart = strspn($old ^ $markdown, "\0");
		$sameEnd = strspn(strrev($old) ^ strrev($markdown), "\0");
		$blocks = $layout->blocks;

		// blocks [0, from) stay: the text up to the end of each is the same, and a blank line or the end follows
		$from = 0;
		while (
			$from < $count
			&& $blocks[$from]->end <= $sameStart
			&& (
				$blocks[$from]->end === $newLength
				|| substr($markdown, $blocks[$from]->end, 2) === self::SEPARATOR
			)
		)
		{
			$from++;
		}
		$changeStart = $from > 0 ? $blocks[$from - 1]->end : 0;

		// blocks [to, count) stay: the text from the start of each is the same, and the start of the text or a blank
		// line comes before it; that blank line is either the one after the kept start or apart from it
		$to = $count;
		while ($to > $from)
		{
			$kept = $oldLength - $blocks[$to - 1]->start;
			$changeEnd = $newLength - $kept;
			if ($kept > $sameEnd || !self::partsFrom($markdown, $from > 0 ? $changeStart : null, $changeEnd))
			{
				break;
			}
			$to--;
		}

		// where every kept block starts in the new text
		$at = [];
		for ($index = 0; $index < $from; $index++)
		{
			$at[$index] = $blocks[$index]->start;
		}
		for ($index = $to; $index < $count; $index++)
		{
			$at[$index] = $blocks[$index]->start + $newLength - $oldLength;
		}
		$at += $this->keptBetween($layout, $markdown, $from, $to, $at);
		ksort($at);

		$edits = [];
		$previous = $from - 1;
		foreach (array_keys($at) as $next)
		{
			if ($next < $from)
			{
				continue;
			}
			$edit = $this->gapEdit($layout, $markdown, $previous + 1, $next, $at);
			if ($edit !== null)
			{
				$edits[] = $edit;
			}
			$previous = $next;
			if ($next >= $to)
			{
				break;
			}
		}
		if ($previous < $to)
		{
			$edit = $this->gapEdit($layout, $markdown, $previous + 1, $count, $at);
			if ($edit !== null)
			{
				$edits[] = $edit;
			}
		}

		for ($index = 1, $total = count($edits); $index < $total; $index++)
		{
			if ($edits[$index]->fromIndex <= $edits[$index - 1]->toIndex)
			{
				// edits grown to meet each other: their text is read as one
				$first = $edits[0]->fromIndex;
				$last = $edits[$total - 1]->toIndex;
				$text = (string)self::changeText($layout, $markdown, $first, $last, $at);

				return [$this->settle($layout, $markdown, new BlockEdit($first, $last, $text), $at)];
			}
		}

		return array_reverse($edits);
	}

	/**
	 * The blocks in [from, to) that are not lossless and that the new text has as they are, in their order, each
	 * apart from what comes before and after it by a blank line; with where each starts in the new text.
	 *
	 * @param array<int, int> $at where the kept blocks around [from, to) start in the new text
	 * @return array<int, int>
	 */
	private function keptBetween(BlockLayout $layout, string $markdown, int $from, int $to, array $at): array
	{
		$found = [];
		$blocks = $layout->blocks;
		$after = $from > 0 ? $at[$from - 1] + $blocks[$from - 1]->end - $blocks[$from - 1]->start : null;
		$limit = $to < $layout->getBlockCount() ? $at[$to] : null;
		for ($index = $from; $index < $to; $index++)
		{
			$block = $blocks[$index];
			if ($block->start === $block->end || $layout->isLossless($index))
			{
				continue;
			}
			$text = $layout->getBlocksMarkdown($index, $index + 1);
			$position = strpos($markdown, $text, $after ?? 0);
			while ($position !== false)
			{
				$end = $position + strlen($text);
				if ($limit !== null && $end > $limit)
				{
					break;
				}
				$apartAfter = $limit === null
					? $end === strlen($markdown) || substr($markdown, $end, 2) === self::SEPARATOR
					: self::partsFrom($markdown, $end, $limit);
				if ($apartAfter && self::partsFrom($markdown, $after, $position))
				{
					$found[$index] = $position;
					$after = $end;

					break;
				}
				$position = strpos($markdown, $text, $position + 1);
			}
		}

		return $found;
	}

	/**
	 * Whether the text from one kept block to the next is apart from both: a blank line after the first and before
	 * the second, one for both when nothing is between them. A null end stands for the start of the text.
	 */
	private static function partsFrom(string $markdown, ?int $end, int $start): bool
	{
		if ($end === null)
		{
			return $start === 0 || ($start >= 2 && substr($markdown, $start - 2, 2) === self::SEPARATOR);
		}
		$between = $start - $end;

		return substr($markdown, $end, 2) === self::SEPARATOR
			&& ($between === 2 || ($between >= 4 && substr($markdown, $start - 2, 2) === self::SEPARATOR));
	}

	/**
	 * The change of the blocks [from, to) between two kept blocks, null when it keeps them.
	 *
	 * @param array<int, int> $at
	 */
	private function gapEdit(BlockLayout $layout, string $markdown, int $from, int $to, array $at): ?BlockEdit
	{
		$change = self::changeText($layout, $markdown, $from, $to, $at);
		if ($change !== null && trim($change, " \t\n") === '' && ($from > 0 || $to < $layout->getBlockCount()))
		{
			return $this->blankEdit($layout, $markdown, $from, $to, $at);
		}
		if ($change === null && $from === $to)
		{
			return null;
		}

		return $this->settle($layout, $markdown, new BlockEdit($from, $to, (string)$change), $at);
	}

	/**
	 * A change of blank lines between the kept blocks: the empty paragraphs it leaves between the nearest blocks
	 * that show something.
	 *
	 * How many empty paragraphs blank lines are depends on what they stand next to (one after an attachment is
	 * lost, two lists only blank lines apart are one list), so the text from the block before them to the block
	 * after them is parsed together. When those blocks read there as they read alone, they stay and only the empty
	 * paragraphs between them change; otherwise they take a new reading of the text and are parsed again with it.
	 *
	 * @param array<int, int> $at
	 */
	private function blankEdit(BlockLayout $layout, string $markdown, int $from, int $to, array $at): ?BlockEdit
	{
		$blocks = $layout->blocks;
		$count = $layout->getBlockCount();
		while ($from > 0 && isset($at[$from - 1]) && $blocks[$from - 1]->start === $blocks[$from - 1]->end)
		{
			$from--;
		}
		while ($to < $count && isset($at[$to]) && $blocks[$to]->start === $blocks[$to]->end)
		{
			$to++;
		}
		$before = $from > 0 ? $from - 1 : null;
		$after = $to < $count ? $to : null;
		$start = $before !== null ? $at[$before] : 0;
		$end = $after !== null ? $at[$after] + $blocks[$after]->end - $blocks[$after]->start : strlen($markdown);
		$context = substr($markdown, $start, $end - $start);

		try
		{
			$head = $before !== null ? $this->parseBlocks($layout->getBlocksMarkdown($before, $before + 1)) : [];
			$tail = $after !== null ? $this->parseBlocks($layout->getBlocksMarkdown($after, $after + 1)) : [];
			$all = $this->parseBlocks($context);
		}
		catch (MemoryExhaustedException $exception)
		{
			throw $exception;
		}
		catch (\Exception)
		{
			// the edit parses the text again and reports what is wrong with it
			$all = null;
		}

		$between = $all === null ? null : self::emptyParagraphsBetween($all, $head, $tail);
		if ($between === null)
		{
			return $this->settle(
				$layout,
				$markdown,
				new BlockEdit($before ?? $from, $after !== null ? $after + 1 : $to, $context),
				$at,
			);
		}
		$empty = array_filter(
			array_slice($blocks, $from, $to - $from),
			static fn(BlockSpan $block): bool => $block->start === $block->end,
		);
		if ($between === $to - $from && count($empty) === $between)
		{
			return null;
		}

		return new BlockEdit($from, $to, str_repeat(self::SEPARATOR, $between));
	}

	/**
	 * How many empty paragraphs the parse has between the given head and tail, null when it has anything else.
	 *
	 * @param list<array<string, mixed>> $all
	 * @param list<array<string, mixed>> $head
	 * @param list<array<string, mixed>> $tail
	 */
	private static function emptyParagraphsBetween(array $all, array $head, array $tail): ?int
	{
		$middle = count($all) - count($head) - count($tail);
		if (
			$middle < 0
			|| CanonicalJson::encode(array_slice($all, 0, count($head))) !== CanonicalJson::encode($head)
			|| CanonicalJson::encode(array_slice($all, count($all) - count($tail))) !== CanonicalJson::encode($tail)
		)
		{
			return null;
		}
		foreach (array_slice($all, count($head), $middle) as $block)
		{
			if ($block['type'] !== 'paragraph' || ($block['content'] ?? []) !== [])
			{
				return null;
			}
		}

		return $middle;
	}

	/**
	 * The change of the whole text grown over the kept blocks next to it until they read in the new text as they
	 * read alone.
	 *
	 * A block is kept by its text, and the text next to it may read it otherwise: after an opening fence it is
	 * code, a list next to a list is one list with it. Such a block is parsed again with the change, and the
	 * comparison of the blocks still keeps it when its new reading is what it was.
	 *
	 * @param array<int, int> $at
	 */
	private function settle(BlockLayout $layout, string $markdown, BlockEdit $edit, array $at): BlockEdit
	{
		$from = $edit->fromIndex;
		$to = $edit->toIndex;
		$text = $edit->markdown;
		$blocks = $layout->blocks;
		$count = $layout->getBlockCount();

		try
		{
			while (true)
			{
				// the empty paragraphs kept next to the edit are blank lines, the text is read past them
				$low = $from;
				$high = $to;
				while ($low > 0 && isset($at[$low - 1]) && $blocks[$low - 1]->start === $blocks[$low - 1]->end)
				{
					$low--;
				}
				while ($high < $count && isset($at[$high]) && $blocks[$high]->start === $blocks[$high]->end)
				{
					$high++;
				}
				$around = $low === $from && $high === $to
					? $text
					: (string)self::changeText($layout, $markdown, $low, $high, $at);
				$before = $low > 0 ? $layout->getBlocksMarkdown($low - 1, $low) : null;
				$after = $high < $count ? $layout->getBlocksMarkdown($high, $high + 1) : null;
				if ($this->readsApart(array_filter([$before, $around, $after], static fn($part) => $part !== null)))
				{
					break;
				}
				$takesBefore = $before !== null && !$this->readsApart([$before, $around]);
				$takesAfter = $after !== null && !$this->readsApart([$around, $after]);
				if (!$takesBefore && !$takesAfter)
				{
					// only all three of them read otherwise, or nothing is left between the neighbours
					[$takesBefore, $takesAfter] = [$before !== null, $after !== null];
				}
				$from = $takesBefore ? $low - 1 : $from;
				$to = $takesAfter ? $high + 1 : $to;
				// past a kept block lie the blocks of the next change, the edit takes them up to the next kept one
				while ($from > 0 && !isset($at[$from - 1]))
				{
					$from--;
				}
				while ($to < $count && !isset($at[$to]))
				{
					$to++;
				}
				$text = (string)self::changeText($layout, $markdown, $from, $to, $at);
			}
		}
		catch (MemoryExhaustedException $exception)
		{
			throw $exception;
		}
		catch (\Exception)
		{
			// the edit parses the text again and reports what is wrong with it
		}

		return $from === $edit->fromIndex && $to === $edit->toIndex ? $edit : $edit->withRange($from, $to, $text);
	}

	/**
	 * Whether the texts one after another, apart by a blank line, read as each of them alone.
	 *
	 * @param array<string> $texts
	 */
	private function readsApart(array $texts): bool
	{
		$texts = array_values(array_filter($texts, static fn(string $text): bool => trim($text, " \t\r\n") !== ''));
		if (count($texts) < 2)
		{
			return true;
		}

		$apart = array_merge(...array_map(fn(string $text): array => $this->parseBlocks($text), $texts));

		$together = $this->parseBlocks(implode(self::SEPARATOR, $texts));

		return CanonicalJson::encode($apart) === CanonicalJson::encode($together);
	}

	/**
	 * @return list<array<string, mixed>>
	 */
	private function parseBlocks(string $markdown): array
	{
		return $this->parsed[$markdown] ??= $this->source->parse($markdown)->blocks;
	}

	/**
	 * The new text between the blocks kept before [from, to) and after it, without the blank lines that part it
	 * from them; null when nothing is there.
	 *
	 * @param array<int, int> $at where the kept blocks start in the new text
	 */
	private static function changeText(BlockLayout $layout, string $markdown, int $from, int $to, array $at): ?string
	{
		$blocks = $layout->blocks;
		$start = $from > 0 ? $at[$from - 1] + $blocks[$from - 1]->end - $blocks[$from - 1]->start : 0;
		$end = $to < $layout->getBlockCount() ? $at[$to] : strlen($markdown);
		$text = substr($markdown, $start, $end - $start);
		if ($from > 0)
		{
			// one blank line between two kept blocks only parts them
			if ($text === '' || ($text === self::SEPARATOR && $to < $layout->getBlockCount()))
			{
				return null;
			}
			$text = substr($text, 2);
		}
		if ($to < $layout->getBlockCount())
		{
			if ($text === '')
			{
				return null;
			}
			$text = substr($text, 0, -2);
		}

		return $text;
	}

	/**
	 * Matches of all the edits in the order of the text, each with the blocks it covers.
	 *
	 * @param list<TextEdit> $edits
	 * @return list<array{match: MatchRange, blocks: BlockRange, new: string, editIndex: int}>
	 */
	private function findMatches(BlockLayout $layout, array $edits): array
	{
		$matcher = new Matcher($layout->getNormalized());
		$matches = [];
		foreach ($edits as $index => $edit)
		{
			try
			{
				foreach ($matcher->find($edit->old, $edit->replaceAll) as $match)
				{
					$matches[] = ['match' => $match, 'new' => $edit->new, 'editIndex' => $index];
				}
			}
			catch (EditException $e)
			{
				throw $e->withEditIndex($index);
			}
		}

		usort(
			$matches,
			static fn(array $a, array $b): int
				=> $a['match']->start <=> $b['match']->start ?: $a['match']->end <=> $b['match']->end,
		);
		self::assertNoOverlap($matches);
		self::assertResultSize($layout, $matches);

		foreach ($matches as $position => $match)
		{
			try
			{
				$matches[$position]['blocks'] = BlockSnapper::snap($layout, $match['match']);
			}
			catch (EditException $e)
			{
				throw $e->withEditIndex($match['editIndex']);
			}
		}

		return $matches;
	}

	/**
	 * Matches of two edits may touch but not overlap; the matches of one edit never overlap.
	 *
	 * @param list<array{match: MatchRange, new: string, editIndex: int}> $matches in the order of the text
	 */
	private static function assertNoOverlap(array $matches): void
	{
		$furthest = null;
		foreach ($matches as $match)
		{
			if ($furthest !== null && $match['match']->start < $furthest['match']->end)
			{
				throw EditsOverlapException::create($furthest['editIndex'], $match['editIndex']);
			}
			if ($furthest === null || $match['match']->end > $furthest['match']->end)
			{
				$furthest = $match;
			}
		}
	}

	/**
	 * The size of the text with every match replaced, before any of it is built: one short text replaced all over
	 * the document by a long one would build many times the limit.
	 *
	 * @param list<array{match: MatchRange, new: string, editIndex: int}> $matches
	 * @throws InvalidEditException
	 */
	private static function assertResultSize(BlockLayout $layout, array $matches): void
	{
		$size = strlen($layout->markdown);
		foreach ($matches as $match)
		{
			$size += strlen($match['new']) - ($match['match']->end - $match['match']->start);
		}
		if ($size > ParseBudget::MAX_BYTES)
		{
			throw InvalidEditException::markdownTooLarge(ParseBudget::MAX_BYTES);
		}
	}

	/**
	 * @param list<array{match: MatchRange, blocks: BlockRange, new: string, editIndex: int}> $matches
	 * @return list<array{from: int, to: int, matches: list<array{match: MatchRange, blocks: BlockRange,
	 *         new: string, editIndex: int}>}> in the order of the document
	 */
	private static function groupByBlocks(array $matches): array
	{
		$groups = [];
		foreach ($matches as $match)
		{
			$last = count($groups) - 1;
			if ($last >= 0 && $match['blocks']->fromIndex <= $groups[$last]['to'])
			{
				$groups[$last]['to'] = max($groups[$last]['to'], $match['blocks']->toIndex);
				$groups[$last]['matches'][] = $match;

				continue;
			}

			$groups[] = [
				'from' => $match['blocks']->fromIndex,
				'to' => $match['blocks']->toIndex,
				'matches' => [$match],
			];
		}

		return $groups;
	}

	/**
	 * @param array{from: int, to: int, matches: list<array{match: MatchRange, new: string, editIndex: int}>} $group
	 */
	private static function toBlockEdit(BlockLayout $layout, array $group): BlockEdit
	{
		$splices = [];
		$editIndexes = [];
		foreach ($group['matches'] as $match)
		{
			$splices[] = [$match['match'], $match['new']];
			$editIndexes[$match['editIndex']] = true;
		}
		$editIndexes = array_keys($editIndexes);
		sort($editIndexes);

		return new BlockEdit(
			$group['from'],
			$group['to'],
			Splicer::spliceBlocks($layout, new BlockRange($group['from'], $group['to']), $splices),
			$editIndexes,
		);
	}

	/**
	 * Groups whose stabilized edits overlap or touch become one group over the blocks of both edits.
	 *
	 * @param list<array{from: int, to: int, matches: list<array<string, mixed>>}> $groups
	 * @param list<BlockEdit> $edits stabilized edits of the groups, in the same order
	 * @return list<array{from: int, to: int, matches: list<array<string, mixed>>}>
	 */
	private static function joinMeeting(array $groups, array $edits): array
	{
		$joined = [];
		foreach ($groups as $position => $group)
		{
			$from = $edits[$position]->fromIndex;
			$to = $edits[$position]->toIndex;
			$last = count($joined) - 1;
			if ($last >= 0 && $from <= $joined[$last]['to'])
			{
				$joined[$last]['to'] = max($joined[$last]['to'], $to);
				$joined[$last]['matches'] = [...$joined[$last]['matches'], ...$group['matches']];

				continue;
			}

			$joined[] = ['from' => $from, 'to' => $to, 'matches' => $group['matches']];
		}

		return $joined;
	}
}
