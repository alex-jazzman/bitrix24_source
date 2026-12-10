<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Search;

final class SnippetExtractor
{
	private const DEFAULT_MAX_LINES = 3;
	private const DEFAULT_LINE_MAX_LEN = 200;
	private const SNIPPET_LEAD = 40;
	private const ELLIPSIS = '…';

	/** @var array<string, int> */
	private array $formSet = [];
	/** @var array<string, array<string, true>> */
	private array $keysByToken = [];

	public function __construct(
		private readonly SearchTextAnalyzer $analyzer = new SearchTextAnalyzer(),
	) {}

	/**
	 * Builds a plain-text preview (no token highlight, no HTML escape) for card-grid display.
	 * Skips the title line (BODY is "title\n<stripped>") and returns up to $maxLines content lines
	 * truncated to $lineMaxLen each, joined by "\n".
	 */
	public function extractPreview(
		string $body,
		int $maxLines = self::DEFAULT_MAX_LINES,
		int $lineMaxLen = self::DEFAULT_LINE_MAX_LEN,
	): string
	{
		if ($body === '' || $maxLines <= 0 || $lineMaxLen <= 0)
		{
			return '';
		}

		$newlinePos = strpos($body, "\n");
		if ($newlinePos === false)
		{
			return '';
		}

		$content = substr($body, $newlinePos + 1);
		$lines = [];
		foreach (explode("\n", $content) as $rawLine)
		{
			$trimmed = trim($rawLine);
			if ($trimmed !== '')
			{
				$lines[] = $trimmed;
			}
			if (count($lines) >= $maxLines)
			{
				break;
			}
		}

		if ($lines === [])
		{
			return '';
		}

		$truncated = array_map(
			function (string $line) use ($lineMaxLen): string {
				return mb_strlen($line) <= $lineMaxLen
					? $line
					: mb_substr($line, 0, $lineMaxLen) . self::ELLIPSIS;
			},
			$lines,
		);

		return implode("\n", $truncated);
	}

	/**
	 * Builds an HTML-safe snippet of a text whose first line is the title: up to three lines starting with a line
	 * of found query words, a line with two found query words in a row first, then the lines with the most different
	 * query words found. A long lead before the first found word is cut. Whole words of the text that count for
	 * the query are wrapped in <mark>; without them the first lines are given as they are.
	 *
	 * @param list<string> $forms normalized words of the text that counted for the query, typos among them
	 */
	public function extract(string $body, ParsedQuery $query, array $forms = []): string
	{
		$lines = $this->contentLines($body);
		if ($lines === [])
		{
			return '';
		}

		$this->formSet = array_flip($forms);
		$this->keysByToken = [];
		$phraseQuery = count($query->phraseWords()) > 1;
		$foundKeys = [];
		$phraseLines = [];
		foreach ($lines as $index => $line)
		{
			$tokens = $this->analyzer->tokens($line);
			$keys = [];
			foreach ($tokens as $token)
			{
				$keys += $this->tokenKeys($query, $token);
			}

			if ($keys !== [])
			{
				$foundKeys[$index] = $keys;
			}
			if ($phraseQuery && $this->hasPhrase($query, $tokens))
			{
				$phraseLines[$index] = true;
			}
		}

		if ($foundKeys === [])
		{
			$escaped = array_map(
				fn(string $line): string => $this->truncateAndEscape($line, null, self::DEFAULT_LINE_MAX_LEN),
				array_slice($lines, 0, self::DEFAULT_MAX_LINES),
			);

			return implode("\n", $escaped);
		}

		[$start, $end] = $this->bestWindow($foundKeys, $phraseLines, count($lines));
		$snippetLines = [];
		for ($index = $start; $index <= $end; $index++)
		{
			$snippetLines[] = $this->markLine($query, $lines[$index], $index === $start);
		}

		return implode("\n", $snippetLines);
	}

	/**
	 * @param list<string> $forms normalized forms selected by the ranker
	 * @return list<array{int, int}> byte offsets and lengths in the supplied plain text
	 */
	public function matchRanges(string $text, ParsedQuery $query, array $forms = []): array
	{
		$this->formSet = array_flip($forms);
		$this->keysByToken = [];

		return $this->countedTokens($query, $text);
	}

	private function truncateAndEscape(string $line, ?int $matchPos, int $maxLen): string
	{
		$len = mb_strlen($line);
		if ($len <= $maxLen)
		{
			return htmlspecialcharsbx($line);
		}

		if ($matchPos === null)
		{
			$truncated = mb_substr($line, 0, $maxLen);

			return htmlspecialcharsbx($truncated) . self::ELLIPSIS;
		}

		$before = intdiv($maxLen, 3);
		$start = max(0, $matchPos - $before);
		$truncated = mb_substr($line, $start, $maxLen);
		$escaped = htmlspecialcharsbx($truncated);
		if ($start > 0)
		{
			$escaped = self::ELLIPSIS . $escaped;
		}
		if ($start + $maxLen < $len)
		{
			$escaped .= self::ELLIPSIS;
		}

		return $escaped;
	}

	/**
	 * The title, escaped piece by piece, with its words that count for the query wrapped in <mark> as in
	 * a snippet; not cut.
	 *
	 * @param list<string> $forms normalized words that counted for the query, typos among them
	 */
	public function markTitle(string $title, ParsedQuery $query, array $forms = []): string
	{
		if ($title === '')
		{
			return '';
		}

		$this->formSet = array_flip($forms);
		$this->keysByToken = [];
		$html = '';
		$position = 0;
		foreach ($this->countedTokens($query, $title) as [$offset, $size])
		{
			$html .= htmlspecialcharsbx(substr($title, $position, $offset - $position));
			$html .= '<mark>' . htmlspecialcharsbx(substr($title, $offset, $size)) . '</mark>';
			$position = $offset + $size;
		}

		return $html . htmlspecialcharsbx(substr($title, $position));
	}

	/**
	 * Trimmed non-empty lines of a text after its title line.
	 *
	 * @return list<string>
	 */
	private function contentLines(string $body): array
	{
		$newlinePos = strpos($body, "\n");
		if ($newlinePos === false)
		{
			return [];
		}

		$lines = [];
		foreach (explode("\n", substr($body, $newlinePos + 1)) as $rawLine)
		{
			$trimmed = trim($rawLine);
			if ($trimmed !== '')
			{
				$lines[] = $trimmed;
			}
		}

		return $lines;
	}

	/**
	 * Whether tokens in a row follow the query words in their order with two of them found; others only link.
	 *
	 * @param list<string> $tokens
	 */
	private function hasPhrase(ParsedQuery $query, array $tokens): bool
	{
		$words = $query->phraseWords();
		$previous = [];
		foreach ($tokens as $token)
		{
			$word = $this->analyzer->normalize($token);
			$counted = $this->tokenKeys($query, $token) !== [] ? 1 : 0;
			$current = [];
			foreach ($words as $position => $queryWord)
			{
				if ($queryWord !== $word)
				{
					continue;
				}

				$current[$position] = ($previous[$position - 1] ?? 0) + $counted;
				if ($current[$position] >= 2)
				{
					return true;
				}
			}

			$previous = $current;
		}

		return false;
	}

	/**
	 * The query words a token of the text counts for: an indexable term by its index, a form counted by the
	 * ranker alone (a typo) by itself. Words the index cannot see do not count.
	 *
	 * @return array<string, true>
	 */
	private function tokenKeys(ParsedQuery $query, string $token): array
	{
		if (isset($this->keysByToken[$token]))
		{
			return $this->keysByToken[$token];
		}

		$keys = [];
		foreach ($this->analyzer->words($token) as $form)
		{
			$index = $query->matchTerm($form);
			if ($index !== null && $query->terms()[$index]['indexable'])
			{
				$keys['term:' . $index] = true;
			}
			elseif ($index === null && isset($this->formSet[$form]))
			{
				$keys['form:' . $form] = true;
			}
		}

		return $this->keysByToken[$token] = $keys;
	}

	/**
	 * The window starting with a line of found words: a line with the phrase first, then more different words
	 * found in the window, then the earlier one.
	 *
	 * @param array<int, array<string, true>> $foundKeys line index => words found in the line
	 * @param array<int, true> $phraseLines
	 * @return array{int, int} [start, end] line indices (inclusive).
	 */
	private function bestWindow(array $foundKeys, array $phraseLines, int $lineCount): array
	{
		$best = null;
		$bestPhrase = false;
		$bestCount = 0;
		foreach (array_keys($foundKeys) as $lineIndex)
		{
			$start = $lineIndex;
			$end = min($lineIndex + self::DEFAULT_MAX_LINES - 1, $lineCount - 1);
			$keys = [];
			for ($index = $start; $index <= $end; $index++)
			{
				$keys += $foundKeys[$index] ?? [];
			}
			$phrase = isset($phraseLines[$lineIndex]);

			$count = count($keys);
			if (
				$best === null
				|| ($phrase && !$bestPhrase)
				|| ($phrase === $bestPhrase && $count > $bestCount)
			)
			{
				$best = [$start, $end];
				$bestPhrase = $phrase;
				$bestCount = $count;
			}
		}

		return $best;
	}

	/**
	 * Escapes a line piece by piece and wraps its whole found words in <mark>; a long line is cut around its
	 * first found word, and only the words inside the cut are marked. The first line of a snippet starts at most
	 * SNIPPET_LEAD characters before its first found word, at the start of a word.
	 */
	private function markLine(ParsedQuery $query, string $line, bool $isFirst): string
	{
		$marks = $this->countedTokens($query, $line);
		if ($marks === [])
		{
			return $this->truncateAndEscape($line, null, self::DEFAULT_LINE_MAX_LEN);
		}

		$from = 0;
		$to = strlen($line);
		$prefix = '';
		$suffix = '';
		$length = mb_strlen($line);
		$matchPos = mb_strlen(substr($line, 0, $marks[0][0]));
		$start = 0;
		if ($isFirst && $matchPos > self::SNIPPET_LEAD)
		{
			$start = $this->leadStart($line, $matchPos);
		}
		elseif (!$isFirst && $length > self::DEFAULT_LINE_MAX_LEN)
		{
			$start = max(0, $matchPos - intdiv(self::DEFAULT_LINE_MAX_LEN, 3));
		}

		if ($start > 0 || $length > self::DEFAULT_LINE_MAX_LEN)
		{
			$from = strlen(mb_substr($line, 0, $start));
			$to = $from + strlen(mb_substr($line, $start, self::DEFAULT_LINE_MAX_LEN));
			$prefix = $start > 0 ? self::ELLIPSIS : '';
			$suffix = $start + self::DEFAULT_LINE_MAX_LEN < $length ? self::ELLIPSIS : '';
		}

		$html = '';
		$position = $from;
		foreach ($marks as [$offset, $size])
		{
			if ($offset < $from || $offset + $size > $to)
			{
				continue;
			}

			$html .= htmlspecialcharsbx(substr($line, $position, $offset - $position));
			$html .= '<mark>' . htmlspecialcharsbx(substr($line, $offset, $size)) . '</mark>';
			$position = $offset + $size;
		}
		$html .= htmlspecialcharsbx(substr($line, $position, $to - $position));

		return $prefix . $html . $suffix;
	}

	/**
	 * The character position of the first word of the line that starts at most SNIPPET_LEAD characters before
	 * $matchPos.
	 */
	private function leadStart(string $line, int $matchPos): int
	{
		$start = 0;
		$previous = 0;
		foreach ($this->tokenOffsets($line) as [$position])
		{
			$start += mb_strlen(substr($line, $previous, $position - $previous));
			$previous = $position;
			if ($start >= $matchPos - self::SNIPPET_LEAD)
			{
				return $start;
			}
		}

		return $matchPos;
	}

	/**
	 * @return list<array{int, int}> byte offset and byte length of each token of the line that counts
	 */
	private function countedTokens(ParsedQuery $query, string $line): array
	{
		return array_values(array_filter(
			$this->tokenOffsets($line),
			fn(array $mark): bool => $this->tokenKeys($query, substr($line, $mark[0], $mark[1])) !== [],
		));
	}

	/**
	 * @return list<array{int, int}> byte offset and byte length of each token of the line
	 */
	private function tokenOffsets(string $line): array
	{
		$offsets = [];
		$offset = 0;
		foreach ($this->analyzer->tokens($line) as $token)
		{
			// Tokens come in the order of the line and nothing between two of them can start a token.
			$position = strpos($line, $token, $offset);
			if ($position === false)
			{
				continue;
			}

			$offset = $position + strlen($token);
			$offsets[] = [$position, strlen($token)];
		}

		return $offsets;
	}
}
