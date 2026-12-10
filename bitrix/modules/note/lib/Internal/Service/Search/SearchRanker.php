<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Search;

use LogicException;

/**
 * Orders search candidates in two stages: by titles and per-word index hits, then by the texts of the best of them.
 *
 * @psalm-import-type Term from ParsedQuery
 */
final class SearchRanker
{
	public const PHRASE_KEY = 'phrase';

	private const TERM_KEY_PREFIX = 'term';
	private const WHOLE_KEY_PREFIX = 'whole';

	private const WEIGHT_COVERAGE = 10.0;
	private const WEIGHT_TITLE_EXACT = 4.0;
	private const WEIGHT_TITLE_COVERAGE = 3.0;
	private const WEIGHT_TITLE_ALL = 2.0;
	private const WEIGHT_PHRASE = 2.5;
	private const WEIGHT_RUN = 1.0;
	private const WEIGHT_PROXIMITY = 1.0;
	private const WEIGHT_BM25 = 1.5;
	private const WEIGHT_EXACT = 0.5;
	private const WEIGHT_HEAD = 0.5;

	private const MATCH_EQUAL = 1.0;
	private const MATCH_BASE = 0.9;
	private const MATCH_TYPO = 0.75;
	private const MATCH_PREFIX = 0.7;

	private const IDF_SMOOTHING = 0.5;
	private const IDF_SHIFT = 0.1;
	private const BM25_K1 = 1.2;
	private const BM25_B = 0.75;
	private const AVERAGE_TEXT_LENGTH = 200;
	private const HITS_TEXT_LENGTH = 200;
	private const TITLE_FREQUENCY_FACTOR = 5;
	private const HEAD_FREQUENCY_FACTOR = 2;
	private const MAX_TEXT_WORDS = 30000;

	private const TYPO_MIN_LENGTH = 5;
	private const TYPO_LONG_LENGTH = 8;
	private const TYPO_MAX_DISTANCE = 1;
	private const TYPO_LONG_MAX_DISTANCE = 2;

	private readonly SearchTextAnalyzer $analyzer;
	private ?ParsedQuery $weightedQuery = null;
	/** @var list<float> */
	private array $termWeights = [];
	/** @var array<int, array{string, int, int, string}> term index => word, length, max distance, first letter */
	private array $typoTerms = [];
	/** @var array<string, array{int, float}|null> */
	private array $matches = [];

	public function __construct(?SearchTextAnalyzer $analyzer = null)
	{
		$this->analyzer = $analyzer ?? new SearchTextAnalyzer();
	}

	/**
	 * Key of the "term is in the text" flag of a candidate; $index is the position in ParsedQuery::terms().
	 */
	public static function termKey(int $index): string
	{
		return self::TERM_KEY_PREFIX . $index;
	}

	/**
	 * Key of the "term is in the text as a whole word" flag of a candidate; set only for a term with a base.
	 */
	public static function wholeKey(int $index): string
	{
		return self::WHOLE_KEY_PREFIX . $index;
	}

	/**
	 * Orders candidates by their titles and by which query words their texts contain. Weighs the query words
	 * by their share of these candidates; rankByTexts() of the same query uses these weights.
	 *
	 * @param array<int, array{title: string, collectionId: int, hits: array<string, bool>}> $hits
	 * @return array<int, float> document id => score, best first
	 */
	public function rankByHits(ParsedQuery $query, array $hits): array
	{
		$this->matches = [];
		if ($query->isEmpty())
		{
			return [];
		}

		$terms = $query->terms();
		$termWords = array_column($terms, 'word');
		$documentCounts = array_fill(0, count($terms), 0);
		$documents = [];
		foreach ($hits as $documentId => $row)
		{
			[$titleWords, $titleTokens] = $this->analyzer->wordsAndTokens($row['title']);
			$foundWords = [];
			foreach ($terms as $index => $term)
			{
				if ($this->isFound($term, $index, $row, $titleWords))
				{
					$foundWords[] = $term['word'];
					$documentCounts[$index]++;
				}
			}

			$phraseHit = (bool)($row['hits'][self::PHRASE_KEY] ?? false);
			$documents[$documentId] = [
				'title' => $titleWords,
				'head' => $foundWords,
				'body' => $phraseHit ? $termWords : [],
				'length' => self::HITS_TEXT_LENGTH,
				'phrase' => $this->isPhraseQuery($query)
					&& ($phraseHit || $this->containsPhrase($query, $titleTokens)),
			];
		}

		$this->weightedQuery = $query;
		$this->termWeights = $this->weighTerms($documentCounts, count($hits));
		$this->typoTerms = $this->prepareTypoTerms($query);

		return array_map(static fn(array $ranked): float => $ranked['score'], $this->rank($query, $documents));
	}

	/**
	 * Indexable query words that none of the candidates contains, in the order of ParsedQuery::terms();
	 * found means the same as in rankByHits().
	 *
	 * @param array<int, array{title: string, collectionId: int, hits: array<string, bool>}> $hits
	 * @return list<Term>
	 */
	public function missingTerms(ParsedQuery $query, array $hits): array
	{
		$missing = array_filter($query->terms(), static fn(array $term): bool => $term['indexable']);
		foreach ($hits as $row)
		{
			if ($missing === [])
			{
				break;
			}

			$titleWords = $this->analyzer->words($row['title']);
			foreach ($missing as $index => $term)
			{
				if ($this->isFound($term, $index, $row, $titleWords))
				{
					unset($missing[$index]);
				}
			}
		}

		return array_values($missing);
	}

	/**
	 * Orders documents by their texts: proximity and phrase of the query words, their forms and typos among
	 * the words of these documents. Needs rankByHits() of the same query first.
	 *
	 * @param array<int, string> $texts document id => text of the index, the title on its first line
	 * @param array<int, string> $titles document id => title
	 * @return array<int, array{score: float, forms: list<string>, terms: list<int>, whole: bool}> best first;
	 *     forms are the words that counted, terms the indexable query words they counted for, whole whether
	 *     every word of the text was read
	 */
	public function rankByTexts(ParsedQuery $query, array $texts, array $titles): array
	{
		$this->matches = [];
		if ($query->isEmpty() || $texts === [])
		{
			return [];
		}

		if ($this->weightedQuery !== $query)
		{
			throw new LogicException('The query words are not weighed: rank the query by hits first.');
		}

		// Measured one by one: the words of a text are not kept past its own document.
		$measured = [];
		$whole = [];
		foreach ($texts as $documentId => $text)
		{
			[$titleWords, $titleTokens] = $this->analyzer->wordsAndTokens($titles[$documentId] ?? '');
			[$bodyWords, $bodyTokens] = $this->analyzer->wordsAndTokens(explode("\n", $text, 2)[1] ?? '');
			$measured[$documentId] = $this->measure($query, [
				'title' => $titleWords,
				'head' => [],
				'body' => $bodyWords,
				'length' => count($bodyWords),
				'phrase' => $this->isPhraseQuery($query)
					&& ($this->containsPhrase($query, $titleTokens) || $this->containsPhrase($query, $bodyTokens)),
			]);
			$whole[$documentId] = count($bodyWords) <= self::MAX_TEXT_WORDS;
		}

		return $this->order($measured, $whole);
	}

	/**
	 * Whether a candidate, whose text is not read, holds a query word by its hits alone: the phrase, a whole
	 * word or a word of the title.
	 *
	 * @param array{title: string, collectionId: int, hits: array<string, bool>} $row
	 */
	public function holdsByHits(ParsedQuery $query, array $row): bool
	{
		$hits = $row['hits'];
		if ($hits[self::PHRASE_KEY] ?? false)
		{
			return true;
		}

		$titleTerms = [];
		foreach ($this->analyzer->words($row['title']) as $word)
		{
			$index = $query->matchTerm($word);
			if ($index !== null)
			{
				$titleTerms[$index] = true;
			}
		}

		foreach ($query->terms() as $index => $term)
		{
			if (!$term['indexable'])
			{
				continue;
			}

			$hasStart = $hits[self::termKey($index)] ?? false;
			$hasWhole = array_key_exists(self::wholeKey($index), $hits) ? $hits[self::wholeKey($index)] : $hasStart;
			if ($hasWhole || isset($titleTerms[$index]))
			{
				return true;
			}
		}

		return false;
	}

	/**
	 * A word the index cannot see counts as found in every candidate.
	 *
	 * @param Term $term
	 * @param array{title: string, collectionId: int, hits: array<string, bool>} $row
	 * @param list<string> $titleWords
	 */
	private function isFound(array $term, int $index, array $row, array $titleWords): bool
	{
		return
			!$term['indexable']
			|| ($row['hits'][self::termKey($index)] ?? false)
			|| in_array($term['word'], $titleWords, true)
		;
	}

	/**
	 * @param list<int> $documentCounts number of candidates with each term
	 * @return list<float>
	 */
	private function weighTerms(array $documentCounts, int $candidateCount): array
	{
		$weights = [];
		foreach ($documentCounts as $count)
		{
			$rarity = ($candidateCount - $count + self::IDF_SMOOTHING) / ($count + self::IDF_SMOOTHING);
			$weights[] = log(1 + $rarity) + self::IDF_SHIFT;
		}

		return $weights;
	}

	/**
	 * The terms a word may count for by a typo, in the order of ParsedQuery::terms().
	 *
	 * @return array<int, array{string, int, int, string}>
	 */
	private function prepareTypoTerms(ParsedQuery $query): array
	{
		$typoTerms = [];
		foreach ($query->terms() as $index => $term)
		{
			$length = mb_strlen($term['word']);
			if ($length < self::TYPO_MIN_LENGTH)
			{
				continue;
			}

			$maxDistance = $length >= self::TYPO_LONG_LENGTH ? self::TYPO_LONG_MAX_DISTANCE : self::TYPO_MAX_DISTANCE;
			$typoTerms[$index] = [$term['word'], $length, $maxDistance, mb_substr($term['word'], 0, 1)];
		}

		return $typoTerms;
	}

	/**
	 * @param array<int, array> $documents words of the title, head and body, length of the text, phrase met
	 * @return array<int, array{score: float, forms: list<string>, terms: list<int>, whole: bool}>
	 */
	private function rank(ParsedQuery $query, array $documents): array
	{
		$measured = [];
		$whole = [];
		foreach ($documents as $documentId => $document)
		{
			$measured[$documentId] = $this->measure($query, $document);
			$whole[$documentId] = $document['length'] <= self::MAX_TEXT_WORDS;
		}

		return $this->order($measured, $whole);
	}

	/**
	 * @param array<int, array> $measured features of each document, from measure()
	 * @param array<int, bool> $whole whether every word of the text was read
	 * @return array<int, array{score: float, forms: list<string>, terms: list<int>, whole: bool}>
	 */
	private function order(array $measured, array $whole): array
	{
		$maxBm25 = 0.0;
		foreach ($measured as $features)
		{
			$maxBm25 = max($maxBm25, $features['bm25']);
		}

		$ranked = [];
		foreach ($measured as $documentId => $features)
		{
			$ranked[$documentId] = [
				'score' => $this->score($features, $maxBm25),
				'forms' => $features['forms'],
				'terms' => $features['terms'],
				'whole' => $whole[$documentId],
			];
		}

		uksort($ranked, static function (int $left, int $right) use ($ranked): int {
			return $ranked[$right]['score'] <=> $ranked[$left]['score'] ?: $right <=> $left;
		});

		return $ranked;
	}

	private function measure(ParsedQuery $query, array $document): array
	{
		$terms = $query->terms();
		$termCount = count($terms);
		$weightSum = array_sum($this->termWeights) ?: 1.0;
		$title = $this->scanWords($query, $document['title']);
		$head = $this->scanWords($query, $document['head']);
		$body = $this->scanWords($query, array_slice($document['body'], 0, self::MAX_TEXT_WORDS));
		$titleWordSet = array_flip($document['title']);
		$bodyWordSet = array_flip($document['body']);
		$lengthNorm =
			self::BM25_K1
			* (1 - self::BM25_B + self::BM25_B * max(1, $document['length']) / self::AVERAGE_TEXT_LENGTH)
		;

		$coverage = 0.0;
		$titleCoverage = 0.0;
		$headCoverage = 0.0;
		$bm25 = 0.0;
		$exact = 0;
		$titleAll = true;
		$counted = [];
		foreach ($terms as $index => $term)
		{
			$weight = $this->termWeights[$index];
			$inTitle = $title['best'][$index] ?? 0.0;
			$inHead = $head['best'][$index] ?? 0.0;
			$best = max($inTitle, $inHead, $body['best'][$index] ?? 0.0);
			$coverage += $weight * $best;
			if ($term['indexable'] && $best > 0)
			{
				$counted[] = $index;
			}
			$titleCoverage += $weight * $inTitle;
			$headCoverage += $weight * $inHead;
			$titleAll = $titleAll && $inTitle > 0;

			$frequency =
				self::TITLE_FREQUENCY_FACTOR * ($title['frequency'][$index] ?? 0.0)
				+ self::HEAD_FREQUENCY_FACTOR * ($head['frequency'][$index] ?? 0.0)
				+ ($body['frequency'][$index] ?? 0.0)
			;
			$bm25 += $weight * $frequency * (self::BM25_K1 + 1) / ($frequency + $lengthNorm);

			if (isset($titleWordSet[$term['word']]) || isset($bodyWordSet[$term['word']]))
			{
				$exact++;
			}
		}

		$isTitleExact = $document['title'] !== [] && $document['title'] === array_column($terms, 'word');
		// A text without any matched word ranks below a text with one.
		$run = $termCount > 1 ? ($this->longestRun($body['positions']) - 1) / ($termCount - 1) : 0.0;

		return [
			'coverage' => $coverage / $weightSum,
			'titleCoverage' => $titleCoverage / $weightSum,
			'headCoverage' => $headCoverage / $weightSum,
			'titleAll' => $titleAll ? 1.0 : 0.0,
			'titleExact' => $isTitleExact ? 1.0 : 0.0,
			'phrase' => $document['phrase'] ? 1.0 : 0.0,
			'run' => $run,
			'proximity' => $termCount > 1 ? $this->proximity($body['positions'], $termCount) : 0.0,
			'bm25' => $bm25,
			'exact' => $exact / max(1, $termCount),
			'forms' => array_values(array_unique(array_merge($title['forms'], $body['forms']))),
			'terms' => $counted,
		];
	}

	private function score(array $features, float $maxBm25): float
	{
		return
			self::WEIGHT_COVERAGE * $features['coverage']
			+ self::WEIGHT_TITLE_EXACT * $features['titleExact']
			+ self::WEIGHT_TITLE_COVERAGE * $features['titleCoverage']
			+ self::WEIGHT_TITLE_ALL * $features['titleAll']
			+ self::WEIGHT_PHRASE * $features['phrase']
			+ self::WEIGHT_RUN * $features['run']
			+ self::WEIGHT_PROXIMITY * $features['proximity']
			+ self::WEIGHT_BM25 * ($maxBm25 > 0 ? $features['bm25'] / $maxBm25 : 0.0)
			+ self::WEIGHT_EXACT * $features['exact']
			+ self::WEIGHT_HEAD * $features['headCoverage']
		;
	}

	/**
	 * @param list<string> $words
	 * @return array{best: array<int, float>, frequency: array<int, float>, positions: array<int, int>,
	 *     forms: list<string>}
	 */
	private function scanWords(ParsedQuery $query, array $words): array
	{
		$best = [];
		$frequency = [];
		$positions = [];
		$forms = [];
		foreach ($words as $position => $word)
		{
			$match = $this->matchWord($query, $word);
			if ($match === null)
			{
				continue;
			}

			[$index, $weight] = $match;
			$best[$index] = max($best[$index] ?? 0.0, $weight);
			$frequency[$index] = ($frequency[$index] ?? 0.0) + $weight;
			$positions[$position] = $index;
			$forms[] = $word;
		}

		return [
			'best' => $best,
			'frequency' => $frequency,
			'positions' => $positions,
			'forms' => array_values(array_unique($forms)),
		];
	}

	/**
	 * @return array{int, float}|null the term the word counts for and the weight of the match
	 */
	private function matchWord(ParsedQuery $query, string $word): ?array
	{
		if (!array_key_exists($word, $this->matches))
		{
			$this->matches[$word] = $this->findMatch($query, $word);
		}

		return $this->matches[$word];
	}

	/**
	 * @return array{int, float}|null
	 */
	private function findMatch(ParsedQuery $query, string $word): ?array
	{
		$index = $query->matchTerm($word);
		if ($index !== null)
		{
			$term = $query->terms()[$index];
			$weight = match (true)
			{
				$word === $term['word'] => self::MATCH_EQUAL,
				$term['base'] !== null && str_starts_with($word, $term['base']) => self::MATCH_BASE,
				default => self::MATCH_PREFIX,
			};

			return [$index, $weight];
		}

		$typoIndex = $this->findTypoTerm($word);

		return $typoIndex !== null ? [$typoIndex, self::MATCH_TYPO] : null;
	}

	/**
	 * The first term of the query the word is a typo of.
	 */
	private function findTypoTerm(string $word): ?int
	{
		if ($this->typoTerms === [])
		{
			return null;
		}

		$wordLength = mb_strlen($word);
		foreach ($this->typoTerms as $index => [$termWord, $termLength, $maxDistance, $firstLetter])
		{
			if (
				abs($wordLength - $termLength) <= $maxDistance
				&& str_starts_with($word, $firstLetter)
				&& $this->distance($termWord, $word, $maxDistance) <= $maxDistance
			)
			{
				return $index;
			}
		}

		return null;
	}

	/**
	 * Edit distance over characters where swapping two adjacent ones is one edit; stops at $max + 1.
	 */
	private function distance(string $from, string $to, int $max): int
	{
		$source = mb_str_split($from);
		$target = mb_str_split($to);
		$sourceLength = count($source);
		$targetLength = count($target);
		if (abs($sourceLength - $targetLength) > $max)
		{
			return $max + 1;
		}

		$beforePrevious = [];
		$previous = range(0, $targetLength);
		for ($i = 1; $i <= $sourceLength; $i++)
		{
			$current = [$i];
			$rowBest = $i;
			for ($j = 1; $j <= $targetLength; $j++)
			{
				$cost = $source[$i - 1] === $target[$j - 1] ? 0 : 1;
				$value = min($previous[$j] + 1, $current[$j - 1] + 1, $previous[$j - 1] + $cost);
				if ($i > 1 && $j > 1 && $source[$i - 1] === $target[$j - 2] && $source[$i - 2] === $target[$j - 1])
				{
					$value = min($value, $beforePrevious[$j - 2] + 1);
				}

				$current[$j] = $value;
				$rowBest = min($rowBest, $value);
			}

			if ($rowBest > $max)
			{
				return $max + 1;
			}

			$beforePrevious = $previous;
			$previous = $current;
		}

		return $previous[$targetLength];
	}

	/**
	 * Longest run of adjacent words of the text matching consecutive query words in the query order.
	 *
	 * @param array<int, int> $positions word position => term index, positions ascending
	 */
	private function longestRun(array $positions): int
	{
		$longest = 0;
		$runs = [];
		foreach ($positions as $position => $index)
		{
			$runs[$position] = ($positions[$position - 1] ?? null) === $index - 1 ? $runs[$position - 1] + 1 : 1;
			$longest = max($longest, $runs[$position]);
		}

		return $longest;
	}

	/**
	 * Share of the query words met in the text, lowered when the smallest span of words holding them all
	 * is longer than their number.
	 *
	 * @param array<int, int> $positions word position => term index, positions ascending
	 */
	private function proximity(array $positions, int $termCount): float
	{
		$needed = count(array_unique($positions));
		if ($needed < 2)
		{
			return 0.0;
		}

		$wordPositions = array_keys($positions);
		$termIndexes = array_values($positions);
		$counts = [];
		$have = 0;
		$left = 0;
		$shortest = PHP_INT_MAX;
		foreach ($termIndexes as $right => $index)
		{
			$counts[$index] = ($counts[$index] ?? 0) + 1;
			$have += $counts[$index] === 1 ? 1 : 0;
			while ($have === $needed)
			{
				$shortest = min($shortest, $wordPositions[$right] - $wordPositions[$left] + 1);
				$counts[$termIndexes[$left]]--;
				$have -= $counts[$termIndexes[$left]] === 0 ? 1 : 0;
				$left++;
			}
		}

		return min(1.0, $needed / $shortest) * ($needed / $termCount);
	}

	private function isPhraseQuery(ParsedQuery $query): bool
	{
		return count($query->phraseWords()) > 1;
	}

	/**
	 * Whether the whole words of a text hold the whole words of the query in a row.
	 *
	 * @param list<string> $tokens normalized whole words of the text, as SearchTextAnalyzer::wordsAndTokens() gives
	 */
	private function containsPhrase(ParsedQuery $query, array $tokens): bool
	{
		return str_contains(' ' . implode(' ', $tokens) . ' ', ' ' . implode(' ', $query->phraseWords()) . ' ');
	}
}
