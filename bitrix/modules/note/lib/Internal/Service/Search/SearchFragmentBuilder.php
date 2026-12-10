<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Search;

final class SearchFragmentBuilder
{
	private const MAX_FRAGMENTS = 3;
	private const MIN_LENGTH = 120;
	private const MAX_LENGTH = 220;
	private const RECENT_LENGTH = 4000;
	private const CONTEXT_BYTES = 2048;
	private const SEED_LETTERS = 8;
	private const MAX_SEEDS = 100;

	public function __construct(
		private readonly MarkdownStripper $stripper = new MarkdownStripper(),
		private readonly SnippetExtractor $highlighter = new SnippetExtractor(),
	) {}

	/**
	 * @param list<string> $forms normalized forms selected by the ranker
	 * @return list<string> escaped text with <mark> as its only HTML
	 */
	public function fromIndex(string $body, ?ParsedQuery $query = null, array $forms = []): array
	{
		$parts = $this->titleAndContent($body, $query);
		if ($parts === null)
		{
			return [];
		}
		[$title, $content] = $parts;
		$pattern = $query === null || $query->isEmpty() ? null : $this->candidatePattern($query, $forms);
		if ($pattern === null)
		{
			return $this->beginning($content, $title);
		}

		[$matches, $fallback] = $this->collect($content, $title, $pattern, $query, $forms);

		return array_slice($matches ?: ($fallback ?: $this->beginning($content, $title)), 0, self::MAX_FRAGMENTS);
	}

	/** @return array{string, string}|null the title and the cleaned text below it */
	private function titleAndContent(string $body, ?ParsedQuery $query): ?array
	{
		$body = SearchIndexBody::withoutTail($body);
		$firstLine = strpos($body, "\n");
		if ($firstLine === false)
		{
			return null;
		}
		$content = substr($body, $firstLine + 1);
		if ($query === null || $query->isEmpty())
		{
			$content = mb_substr($content, 0, self::RECENT_LENGTH);
		}
		$content = str_replace(["\r\n", "\r"], "\n", $content);
		$content = (string)preg_replace('/<!--.*?-->|<(script|style)\b[^>]*>.*?<\/\1>/isu', '', $content);

		return [trim(substr($body, 0, $firstLine)), $content];
	}

	/**
	 * Walks the candidates of the seeds through the text and reads the fragments of the context of each.
	 *
	 * @param list<string> $forms
	 * @return array{list<string>, list<string>} the fragments with a match and the fallback ones
	 */
	private function collect(string $content, string $title, string $pattern, ParsedQuery $query, array $forms): array
	{
		$metadataEnd = $this->metadata(explode("\n", $content), $title)['length'];
		$matches = [];
		$fallback = [];
		$offset = 0;
		$previousMatchTo = null;
		$length = strlen($content);
		while ($offset < $length && preg_match($pattern, $content, $candidate, PREG_OFFSET_CAPTURE, $offset) === 1)
		{
			$position = $candidate[0][1];
			[$result, $from, $to] = $this->candidateFragments(
				$content,
				$title,
				$position,
				$offset,
				$metadataEnd,
				$query,
				$forms,
			);
			$found = $this->withEllipses($result['matches'], $content, $from, $to);
			if ($found !== [])
			{
				$adjacent = $previousMatchTo !== null && $from >= $previousMatchTo
					&& trim(substr($content, $previousMatchTo, $from - $previousMatchTo)) === '';
				$matches = $this->appendMatches($matches, $found, $adjacent);
				$previousMatchTo = $to;
			}
			$fallback = array_slice(
				array_unique(array_merge($fallback, $this->withEllipses($result['fallback'], $content, $from, $to))),
				0,
				self::MAX_FRAGMENTS,
			);
			if (count($matches) >= self::MAX_FRAGMENTS)
			{
				break;
			}
			$offset = max($to, $position + strlen($candidate[0][0]));
		}

		return [$matches, $fallback];
	}

	/**
	 * @param list<string> $forms
	 * @return array{array{matches: list<string>, fallback: list<string>}, int, int} the fragments and the context
	 */
	private function candidateFragments(
		string $content,
		string $title,
		int $position,
		int $offset,
		int $metadataEnd,
		ParsedQuery $query,
		array $forms,
	): array
	{
		[$from, $to] = $this->context($content, $position, $offset);
		if ($position < $metadataEnd)
		{
			[$text, $from, $to] = $this->metadataContext($content, $position, $from, $to);

			return [$this->extract($text, $title, $query, $forms, true), $from, $to];
		}

		$from = max($from, $metadataEnd);
		$text = substr($content, $from, $to - $from);

		return [$this->extract($text, $title, $query, $forms, $from === 0), $from, $to];
	}

	/**
	 * Marks a fragment cut out of the middle of a line.
	 *
	 * @param list<string> $fragments
	 * @return list<string>
	 */
	private function withEllipses(array $fragments, string $content, int $from, int $to): array
	{
		if ($fragments !== [] && $from > 0 && $content[$from - 1] !== "\n")
		{
			$fragments[0] = str_starts_with($fragments[0], '…') ? $fragments[0] : '…' . $fragments[0];
		}
		$last = count($fragments) - 1;
		if ($last >= 0 && $to < strlen($content) && $content[$to] !== "\n")
		{
			$fragments[$last] .= str_ends_with($fragments[$last], '…') ? '' : '…';
		}

		return $fragments;
	}

	/**
	 * Adds the fragments of a context; the first one joins the last fragment of the previous context when only
	 * blank space parts them and the two fit a fragment.
	 *
	 * @param list<string> $matches
	 * @param list<string> $fragments
	 * @return list<string>
	 */
	private function appendMatches(array $matches, array $fragments, bool $adjacent): array
	{
		foreach ($fragments as $index => $fragment)
		{
			if (in_array($fragment, $matches, true))
			{
				continue;
			}
			$last = count($matches) - 1;
			$merged = $last >= 0 ? $matches[$last] . ' ' . $fragment : '';
			if ($adjacent && $index === 0 && $last >= 0 && !str_ends_with($matches[$last], '…')
				&& !str_starts_with($fragment, '…')
				&& mb_strlen(html_entity_decode(strip_tags($merged), ENT_QUOTES | ENT_HTML5, 'UTF-8'))
					<= self::MAX_LENGTH)
			{
				$matches[$last] = $merged;
			}
			else
			{
				$matches[] = $fragment;
			}
		}

		return $matches;
	}

	/** @param list<string> $forms */
	private function candidatePattern(ParsedQuery $query, array $forms): ?string
	{
		$seeds = [];
		foreach ($query->terms() as $term)
		{
			if ($term['indexable'])
			{
				$seeds[] = $term['base'] ?? $term['word'];
			}
		}
		// The words of the query go first: a cut of the seeds drops only the forms found by the ranker.
		$prefixes = [];
		foreach (array_merge($seeds, $forms) as $seed)
		{
			$prefix = strtr(mb_strtolower(mb_substr($seed, 0, self::SEED_LETTERS)), ['ё' => 'е']);
			if ($prefix !== '')
			{
				$prefixes[$prefix] = true;
			}
		}
		// A seed that begins with another one matches nothing the shorter one misses.
		$seeds = [];
		foreach (array_keys($prefixes) as $prefix)
		{
			$prefix = (string)$prefix;
			for ($length = mb_strlen($prefix) - 1; $length > 0; $length--)
			{
				if (isset($prefixes[mb_substr($prefix, 0, $length)]))
				{
					continue 2;
				}
			}
			$seeds[] = $prefix;
		}
		if ($seeds === [])
		{
			return null;
		}
		// PCRE refuses a pattern of a few hundred such seeds as too large.
		$seeds = array_slice($seeds, 0, self::MAX_SEEDS);
		// Seeds may overmatch; the existing tokenizer verifies only the selected context.
		$escaped = array_map(
			static function (string $seed): string {
				$letters = mb_str_split($seed);
				$parts = array_map(
					static fn(string $letter): string => strtr(preg_quote($letter, '~'), ['е' => '[её]', 'ё' => '[её]']),
					$letters,
				);

				return implode('[_\-.+]*', $parts);
			},
			$seeds,
		);

		return '~(?:' . implode('|', $escaped) . ')~iu';
	}

	/** @return array{int, int} byte offsets, end exclusive */
	private function context(string $content, int $position, int $minimum): array
	{
		$length = strlen($content);
		$from = max($minimum, $position - self::CONTEXT_BYTES);
		$before = substr($content, $from, $position - $from);
		$paragraph = strrpos($before, "\n\n");
		if ($paragraph !== false)
		{
			$from += $paragraph + 2;
		}
		elseif ($from > 0)
		{
			while ($from < $position && (ord($content[$from]) & 0xC0) === 0x80)
			{
				$from++;
			}
			while ($from < $position && !str_contains(" \t\n", $content[$from - 1]))
			{
				$from++;
			}
		}
		$to = min($length, $position + self::CONTEXT_BYTES);
		// Only a break inside the context counts: a search of the whole rest would read it again for every match.
		$paragraph = strpos(substr($content, $position, $to + 2 - $position), "\n\n");
		if ($paragraph !== false)
		{
			$to = $position + $paragraph;
		}
		elseif ($to < $length)
		{
			while ($to > $position && !str_contains(" \t\n", $content[$to]))
			{
				$to--;
			}
		}

		if ($to <= $position)
		{
			$to = $position;
			while ($to < $length && !str_contains(" \t\n", $content[$to]))
			{
				$to++;
			}
		}

		return [$from, $to];
	}

	/** @return array{string, int, int} */
	private function metadataContext(string $content, int $position, int $from, int $to): array
	{
		// Searched back from the match in place: a copy of the text before it would cost every match the length
		// of the whole beginning of the article.
		$lineStart = $position > 0 ? strrpos($content, "\n", $position - 1 - strlen($content)) : false;
		$lineStart = $lineStart === false ? 0 : $lineStart + 1;
		$lineEnd = strpos($content, "\n", $position);
		$lineEnd = $lineEnd === false ? strlen($content) : $lineEnd;
		// A cut of the whole text reads it from its beginning on PHP 8.2: the line is cut first.
		$head = mb_strcut(substr($content, $lineStart, min(256, $lineEnd - $lineStart)), 0, 256);
		if (!preg_match('/^\s*([a-z_][a-z0-9_.-]*):[ \t]*/iu', $head, $key))
		{
			return [substr($content, $from, $to - $from), $from, $to];
		}
		$valueStart = $lineStart + strlen($key[0]);
		$from = max($from, $valueStart);
		$to = min($to, $lineEnd);
		$value = trim(substr($content, $from, $to - $from), " \t\n\"'");

		return [$key[1] . ': "' . $value . '"', $from === $valueStart ? $lineStart : $from, $to];
	}

	/** @return list<string> */
	private function beginning(string $content, string $title): array
	{
		$prefix = mb_substr($content, 0, self::RECENT_LENGTH);
		$result = $this->extract($prefix, $title, null, [], true);

		return $result['beginning'];
	}

	/** @return array{matches: list<string>, fallback: list<string>, beginning: list<string>} */
	private function extract(
		string $content,
		string $title,
		?ParsedQuery $query,
		array $forms,
		bool $metadataPrefix,
	): array
	{
		$matches = [];
		$fallback = [];
		$beginning = [];
		$briefBeginning = [];
		$previousMatch = false;
		foreach ($this->blocks($content, $title, $metadataPrefix) as $block)
		{
			$text = null;
			if ($query === null && !$block['excluded'] && count($beginning) < 2)
			{
				$text = $this->clean($block['text']);
				if ($text !== '')
				{
					[$from, $to] = $this->window($text, 0);
					$fragment = $this->render($text, $from, $to, null, []);
					if (mb_strlen($text) < 40 && $this->isShortCell($text))
					{
						if (!in_array($fragment, $briefBeginning, true) && count($briefBeginning) < 2)
						{
							$briefBeginning[] = $fragment;
						}
					}
					elseif (!in_array($fragment, $beginning, true))
					{
						$beginning[] = $fragment;
					}
				}
			}
			if ($query === null)
			{
				if (count($beginning) >= 2)
				{
					break;
				}
				continue;
			}
			if ($this->highlighter->matchRanges($block['queryText'] ?? $block['text'], $query, $forms) === [])
			{
				$previousMatch = false;
				continue;
			}
			$text ??= $this->clean($block['text']);
			$ranges = $this->highlighter->matchRanges($text, $query, $forms);
			if ($ranges === [])
			{
				if (isset($block['queryText']) && $text !== '' && count($fallback) < self::MAX_FRAGMENTS)
				{
					[$from, $to] = $this->window($text, 0);
					$fragment = $this->render($text, $from, $to, null, []);
					if (!in_array($fragment, $fallback, true))
					{
						$fallback[] = $fragment;
					}
				}
				$previousMatch = false;
				continue;
			}
			$fragments = $this->matchingFragments($text, $ranges, $query, $forms);
			if ($block['excluded'])
			{
				$fallback = array_slice(array_unique(array_merge($fallback, $fragments)), 0, self::MAX_FRAGMENTS);
				$previousMatch = false;
				continue;
			}
			foreach ($fragments as $fragment)
			{
				if (in_array($fragment, $matches, true))
				{
					continue;
				}
				$last = count($matches) - 1;
				$merged = $last >= 0 ? $matches[$last] . ' ' . $fragment : '';
				$plain = html_entity_decode(strip_tags($merged), ENT_QUOTES | ENT_HTML5, 'UTF-8');
				if ($previousMatch && $last >= 0 && mb_strlen($plain) <= self::MAX_LENGTH
					&& !str_ends_with($matches[$last], '…') && !str_starts_with($fragment, '…'))
				{
					$matches[$last] = $merged;
				}
				else
				{
					$matches[] = $fragment;
				}
				$previousMatch = true;
			}
			if (count($matches) >= self::MAX_FRAGMENTS)
			{
				break;
			}
		}

		return ['matches' => $matches, 'fallback' => $fallback, 'beginning' => $beginning ?: $briefBeginning];
	}

	private function looksLikeCode(string $line): bool
	{
		$trimmed = trim($line);
		if ($trimmed === '')
		{
			return false;
		}
		if (preg_match(
			'/^\s*(?:[{}\[\]]|(?:const|let|var|return|function|class|def|import|SELECT|INSERT|UPDATE|'
			. 'graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt)\b)'
			. '|(?:=>|===|:=|-->|<--)|^\s*[\p{L}\p{N}_.$]+\s*=(?!=)'
			. '|^\s*[\p{L}_][\p{L}\p{N}_.]*\([^)]*\);?\s*$'
			. '|\\\\(?:frac|sum|int|begin|end|sqrt)\b|\$\$|^\s*[\p{L}\p{N}_]+\s*[+^=≤≥≠≈]\s*[\p{L}\p{N}]'
			. '|^[∑√∫]'
			. '|^\s*\|.*\||^\s*```|^\s*~~~|<(?:table|pre|math)\b'
			. '|^\s*(?:[\p{L}\p{N}_.-]+\s+){1,5}[\d.,%+-]+\s*$/iu',
			$line,
		) === 1)
		{
			return true;
		}
		$symbols = preg_match_all('/[{}();=<>\[\]]/u', $trimmed);

		return ($symbols >= 3 && $symbols / max(1, mb_strlen($trimmed)) >= 0.12)
			|| preg_match('/^(?: {4}|\t)\S/u', $line) === 1;
	}

	private function isShortCell(string $line): bool
	{
		$text = trim($line);
		if ($text === '' || mb_strlen($text) > 64 || preg_match('/[.!?…:](?:\s|$)/u', $text))
		{
			return false;
		}

		return preg_match(
			'/\b(?:is|are|was|were|has|have|can|must|should|will|use|contains|returns|requires|allows)\b'
			. '|\b(?:нужно|можно|нельзя|следует|должен|должны|есть|будет|будут)\b'
			. '|\p{L}{3,}(?:ется|ются|ится|атся|ятся|лись|лась|лось|йте|ешь|ете|ют|ут)\b/iu',
			$text,
		) !== 1;
	}

	/** @return array{values: array<int, string>, length: int} */
	private function metadata(array $lines, string $title): array
	{
		$title = mb_strtolower($this->clean($title));
		$metadata = [];
		$length = 0;
		foreach ($lines as $index => $line)
		{
			$trimmed = trim($line);
			if ($trimmed === '' || $trimmed === '---'
				|| (strlen($line) < strlen($title) * 4 + 64 && mb_strtolower($this->clean($line)) === $title))
			{
				$length += strlen($line) + 1;
				continue;
			}
			if (!preg_match('/^\s*([a-z_][a-z0-9_.-]*):[ \t]*(.*)$/iu', $line, $match)
				|| in_array(mb_strtolower($match[1]), ['http', 'https'], true))
			{
				break;
			}
			$value = trim(html_entity_decode($match[2], ENT_QUOTES | ENT_HTML5, 'UTF-8'));
			if ($value !== '' && ($value[0] === '"' || $value[0] === "'"))
			{
				$quote = $value[0];
				$value = substr($value, 1);
				if (str_ends_with($value, $quote))
				{
					$value = substr($value, 0, -1);
				}
			}
			$duplicateTitle = strlen($value) < strlen($title) * 4 + 64
				&& mb_strtolower($this->clean($value)) === $title;
			$metadata[$index] = $duplicateTitle ? '' : $value;
			$length += strlen($line) + 1;
		}

		return ['values' => $metadata, 'length' => $length];
	}

	/** @return \Generator<int, array{text: string, excluded: bool, queryText?: string}> */
	private function blocks(string $content, string $title, bool $metadataPrefix): \Generator
	{
		$lines = explode("\n", str_replace(["\r\n", "\r"], "\n", $content));
		$metadata = $metadataPrefix ? $this->metadata($lines, $title)['values'] : [];
		$title = mb_strtolower($this->clean($title));

		$tableLines = [];
		$run = [];
		foreach ($lines as $index => $line)
		{
			if ($this->isShortCell($line))
			{
				$run[] = $index;
			}
			else
			{
				if (count($run) >= 4)
				{
					$tableLines += array_fill_keys($run, true);
				}
				$run = [];
			}
		}
		if (count($run) >= 4)
		{
			$tableLines += array_fill_keys($run, true);
		}

		$paragraph = [];
		foreach ($lines as $index => $line)
		{
			if (isset($metadata[$index]))
			{
				if ($metadata[$index] !== '')
				{
					yield ['text' => $metadata[$index], 'excluded' => true, 'queryText' => $line];
				}
				continue;
			}
			$trimmed = trim($line);
			$excluded = isset($tableLines[$index]) || $this->looksLikeCode($line);
			if ($trimmed === '' || $excluded)
			{
				if ($paragraph !== [])
				{
					yield ['text' => implode("\n", $paragraph), 'excluded' => false];
					$paragraph = [];
				}
				if ($excluded && $trimmed !== '')
				{
					yield ['text' => $trimmed, 'excluded' => true];
				}
				continue;
			}
			if ($paragraph === [] && mb_strtolower($this->clean($line)) === $title)
			{
				continue;
			}
			$paragraph[] = $line;
		}
		if ($paragraph !== [])
		{
			yield ['text' => implode("\n", $paragraph), 'excluded' => false];
		}
	}

	private function clean(string $text): string
	{
		$text = (string)preg_replace('/(?<!!)\[([^\]]+)\]\((?:[^()]|\([^()]*\))*\)/u', '$1', $text);
		$text = $this->stripper->strip($text);
		$text = (string)preg_replace('/\[\[[^\]\n]*\]\]|@\{[^}\n]*\}/u', ' ', $text);
		$text = html_entity_decode($text, ENT_QUOTES | ENT_HTML5, 'UTF-8');
		$text = (string)preg_replace('/<\/?(?:td|th|tr|p|div|br|li|pre|table)\b[^>]*>/iu', ' ', $text);
		$text = strip_tags($text);
		$text = (string)preg_replace('/!?\[([^\]]+)\](?:\([^)]*\)|\[[^\]]*\])/u', '$1', $text);
		$text = (string)preg_replace('/(?:^|\s)[#>*+]+\s*|[`*|~]|\$\$?|\\\\[\[\]()]/u', ' ', $text);

		return trim((string)preg_replace('/[\s\p{Z}\x{200B}]+/u', ' ', $text));
	}

	/** @param list<array{int, int}> $ranges byte offsets and lengths */
	private function matchingFragments(
		string $text,
		array $ranges,
		ParsedQuery $query,
		array $forms,
		int $limit = self::MAX_FRAGMENTS,
	): array
	{
		$windows = [];
		$skipUntil = 0;
		$boundaries = $this->sentenceBoundaries($text);
		foreach ($ranges as [$offset])
		{
			if ($offset < $skipUntil)
			{
				continue;
			}
			[$from, $to] = $this->window($text, mb_strlen(substr($text, 0, $offset)), $boundaries);
			$skipUntil = strlen(mb_substr($text, 0, $to));
			$last = count($windows) - 1;
			if ($last >= 0 && $from <= $windows[$last][1] + 1)
			{
				if ($to - $windows[$last][0] <= self::MAX_LENGTH)
				{
					$windows[$last][1] = max($windows[$last][1], $to);
				}
				continue;
			}
			$windows[] = [$from, $to];
			if (count($windows) >= $limit)
			{
				break;
			}
		}

		return array_map(fn(array $range): string => $this->render($text, $range[0], $range[1], $query, $forms), $windows);
	}

	/** @return list<int> character offsets after sentence endings */
	private function sentenceBoundaries(string $text): array
	{
		preg_match_all('/[.!?…][»”"\x{2019})\]]*(?:\s+|$)/u', $text, $ends, PREG_OFFSET_CAPTURE);
		$boundaries = [0];
		$previous = 0;
		$characters = 0;
		foreach ($ends[0] as [$ending, $offset])
		{
			$end = $offset + strlen($ending);
			$characters += mb_strlen(substr($text, $previous, $end - $previous));
			$boundaries[] = $characters;
			$previous = $end;
		}
		$boundaries[] = mb_strlen($text);

		return array_values(array_unique($boundaries));
	}

	/** @return array{int, int} character offsets, end exclusive */
	private function window(string $text, int $match, ?array $boundaries = null): array
	{
		$length = mb_strlen($text);
		$boundaries ??= $this->sentenceBoundaries($text);
		$from = 0;
		$to = $length;
		foreach ($boundaries as $boundary)
		{
			if ($boundary <= $match)
			{
				$from = $boundary;
			}
			elseif ($boundary > $match)
			{
				$to = $boundary;
				break;
			}
		}
		if ($to - $from <= self::MAX_LENGTH)
		{
			foreach ($boundaries as $boundary)
			{
				if ($to - $from >= self::MIN_LENGTH)
				{
					break;
				}
				if ($boundary > $to && $boundary - $from <= self::MAX_LENGTH)
				{
					$to = $boundary;
				}
			}

			return [$from, $to];
		}

		$start = max($from, $match - 70);
		$end = min($to, $start + self::MAX_LENGTH);
		if ($end === $to)
		{
			$start = max($from, $end - self::MAX_LENGTH);
		}
		while ($start > $from && $start < $match && !preg_match('/\s/u', mb_substr($text, $start - 1, 1)))
		{
			$start++;
		}
		while ($end < $to && $end > $match && !preg_match('/\s/u', mb_substr($text, $end, 1)))
		{
			$end--;
		}

		if ($end <= $match)
		{
			$end = $match;
			while ($end < $to && !preg_match('/\s/u', mb_substr($text, $end, 1)))
			{
				$end++;
			}
		}

		return [$start, $end];
	}

	private function render(string $text, int $from, int $to, ?ParsedQuery $query, array $forms): string
	{
		$plain = trim(mb_substr($text, $from, $to - $from));
		$html = htmlspecialcharsbx($plain, ENT_QUOTES | ENT_SUBSTITUTE);
		if ($query !== null)
		{
			$html = $this->highlighter->markTitle($plain, $query, $forms);
		}

		return ($from > 0 ? '…' : '') . $html . ($to < mb_strlen($text) ? '…' : '');
	}
}
