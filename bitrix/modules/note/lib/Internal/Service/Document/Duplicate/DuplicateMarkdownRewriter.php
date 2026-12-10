<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Document\Duplicate;

/**
 * Rewrites the markdown of a copy by the tokens {@see DuplicateMarkdownTokens::parse()} found: a copied file gets
 * its new id, a skipped one leaves the text the way the editor would drop its node. Everything outside the
 * tokens stays byte for byte.
 *
 * Tokens are applied from the last one back, each to the text the later ones left, and the result is assembled
 * in pieces in the same pass: the text before the token being applied is still the original, the rewritten text
 * after it is a list of pieces, so no token copies the whole markdown.
 */
final class DuplicateMarkdownRewriter
{
	private const FILE_ID_PATTERN = '/fileId=\d+/';
	private const CELL_BREAK_PATTERN = '/<br\s*\/?>/Ai';
	private const CELL_BREAK_BEFORE_PATTERN = '/<br\s*\/?>$/i';
	/** What a text cut short may still continue into a cell break. */
	private const CELL_BREAK_UNFINISHED_PATTERN = '/^<br\s*\/?$/Di';
	/** Every byte a cell break consists of, the end of the line `$` may stop before included. */
	private const CELL_BREAK_BYTES = "<>/bBrR \t\n\r\v\f";
	private const CELL_BREAK_HEAD_BYTES = 64;

	/**
	 * @param list<array{kind: string, id: int, offset: int, length: int, context: string}> $tokens
	 * @param array<int, int> $fileMap Original fileId => fileId of its copy.
	 * @param int[] $skipped fileIds whose tokens are removed.
	 */
	public static function rewrite(string $markdown, array $tokens, array $fileMap, array $skipped): string
	{
		$fileTokens = array_filter(
			$tokens,
			static fn(array $token): bool => $token['kind'] === DuplicateMarkdownTokens::KIND_FILE,
		);
		usort($fileTokens, static fn(array $a, array $b): int => $b['offset'] <=> $a['offset']);

		$skippedIds = array_flip(array_map('intval', $skipped));

		// Before $cut the text is the original; $tail is the rewritten text after it, as [source, from, to]
		// pieces with the one nearest to $cut last.
		$cut = strlen($markdown);
		$tail = [];
		foreach ($fileTokens as $token)
		{
			$id = (int)$token['id'];
			if (isset($skippedIds[$id]))
			{
				[$from, $to] = self::removalRange($markdown, $token, $cut, $tail);
				$text = '';
			}
			elseif (isset($fileMap[$id]))
			{
				$from = $token['offset'];
				$to = $from + $token['length'];
				$text = substr($markdown, $from, $token['length']);
				$text = (string)preg_replace(self::FILE_ID_PATTERN, 'fileId=' . (int)$fileMap[$id], $text, 1);
			}
			else
			{
				continue;
			}

			if ($to > $cut)
			{
				self::dropTailHead($tail, $to - $cut);
			}
			elseif ($to < $cut)
			{
				$tail[] = [$markdown, $to, $cut];
			}

			if ($text !== '')
			{
				$tail[] = [$text, 0, strlen($text)];
			}

			$cut = $from;
		}

		$parts = [substr($markdown, 0, $cut)];
		for ($i = count($tail) - 1; $i >= 0; $i--)
		{
			[$source, $from, $to] = $tail[$i];
			$parts[] = substr($source, $from, $to - $from);
		}

		return implode('', $parts);
	}

	/**
	 * The range a skipped token takes with it, in the text the later tokens left: the original before $cut,
	 * $tail after it.
	 *
	 * @param list<array{string, int, int}> $tail
	 * @return array{int, int}
	 */
	private static function removalRange(string $markdown, array $token, int $cut, array $tail): array
	{
		$start = $token['offset'];
		$end = $start + $token['length'];

		switch ($token['context'])
		{
			case DuplicateMarkdownTokens::CONTEXT_BLOCK:
			case DuplicateMarkdownTokens::CONTEXT_CONTAINER:
				$lineStart = $start > 0 ? strrpos($markdown, "\n", $start - strlen($markdown) - 1) : false;
				$lineStart = $lineStart === false ? 0 : $lineStart + 1;
				$lineEnd = self::findLineEnd($markdown, $end, $cut, $tail);
				if ($lineEnd !== null)
				{
					return [$lineStart, $lineEnd + 1];
				}

				return [max(0, $lineStart - 1), $cut + self::tailLength($tail)];

			case DuplicateMarkdownTokens::CONTEXT_CELL:
				$breakAfter = self::matchCellBreakAfter($markdown, $end, $cut, $tail);
				if ($breakAfter > 0)
				{
					return [$start, $end + $breakAfter];
				}

				// A break before the token consists of break bytes only, so it lies within their run.
				$runStart = $start;
				while ($runStart > 0 && str_contains(self::CELL_BREAK_BYTES, $markdown[$runStart - 1]))
				{
					$runStart--;
				}

				$before = substr($markdown, $runStart, $start - $runStart);
				if (preg_match(self::CELL_BREAK_BEFORE_PATTERN, $before, $match))
				{
					return [$start - strlen($match[0]), $end];
				}

				return [$start, $end];

			default:
				return [$start, $end];
		}
	}

	/**
	 * @param list<array{string, int, int}> $tail
	 */
	private static function findLineEnd(string $markdown, int $from, int $cut, array $tail): ?int
	{
		$span = strcspn($markdown, "\n", $from, $cut - $from);
		if ($from + $span < $cut)
		{
			return $from + $span;
		}

		$offset = $cut;
		for ($i = count($tail) - 1; $i >= 0; $i--)
		{
			[$source, $pieceFrom, $pieceTo] = $tail[$i];
			$span = strcspn($source, "\n", $pieceFrom, $pieceTo - $pieceFrom);
			if ($span < $pieceTo - $pieceFrom)
			{
				return $offset + $span;
			}

			$offset += $pieceTo - $pieceFrom;
		}

		return null;
	}

	/**
	 * Length of the cell break right after $from, 0 when there is none. Only the head of the text is read,
	 * longer when the head ends inside what may still be a break.
	 *
	 * @param list<array{string, int, int}> $tail
	 */
	private static function matchCellBreakAfter(string $markdown, int $from, int $cut, array $tail): int
	{
		for ($limit = self::CELL_BREAK_HEAD_BYTES; ; $limit *= 2)
		{
			$head = self::readHead($markdown, $from, $cut, $tail, $limit);
			if (preg_match(self::CELL_BREAK_PATTERN, $head, $match))
			{
				return strlen($match[0]);
			}

			if (strlen($head) < $limit || !preg_match(self::CELL_BREAK_UNFINISHED_PATTERN, $head))
			{
				return 0;
			}
		}
	}

	/**
	 * Up to $limit bytes of the text from $from on.
	 *
	 * @param list<array{string, int, int}> $tail
	 */
	private static function readHead(string $markdown, int $from, int $cut, array $tail, int $limit): string
	{
		$head = substr($markdown, $from, min($limit, $cut - $from));
		for ($i = count($tail) - 1; $i >= 0 && strlen($head) < $limit; $i--)
		{
			[$source, $pieceFrom, $pieceTo] = $tail[$i];
			$head .= substr($source, $pieceFrom, min($limit - strlen($head), $pieceTo - $pieceFrom));
		}

		return $head;
	}

	/**
	 * @param list<array{string, int, int}> $tail
	 */
	private static function tailLength(array $tail): int
	{
		$length = 0;
		foreach ($tail as [, $from, $to])
		{
			$length += $to - $from;
		}

		return $length;
	}

	/**
	 * @param list<array{string, int, int}> $tail
	 */
	private static function dropTailHead(array &$tail, int $bytes): void
	{
		while ($bytes > 0 && $tail !== [])
		{
			$last = count($tail) - 1;
			$pieceLength = $tail[$last][2] - $tail[$last][1];
			if ($pieceLength > $bytes)
			{
				$tail[$last][1] += $bytes;

				return;
			}

			$bytes -= $pieceLength;
			array_pop($tail);
		}
	}
}
