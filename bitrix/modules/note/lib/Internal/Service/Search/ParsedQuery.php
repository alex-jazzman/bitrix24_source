<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Search;

/**
 * @psalm-type Term = array{typed: string, word: string, base: ?string, prefix: bool, indexable: bool}
 */
final class ParsedQuery
{
	/** Letters a form may have past the part it shares with the query word, on either side. */
	public const FORM_TAIL_LENGTH = 3;

	/** @var array<string, int> */
	private readonly array $termByWord;

	/**
	 * @param list<Term> $terms
	 * @param list<string> $phraseWords
	 */
	public function __construct(
		private readonly array $terms,
		private readonly array $phraseWords,
	)
	{
		$termByWord = [];
		foreach ($terms as $index => $term)
		{
			$termByWord[$term['word']] ??= $index;
		}
		$this->termByWord = $termByWord;
	}

	public function isEmpty(): bool
	{
		return $this->terms === [];
	}

	/**
	 * Everything of the query the selection, the ranking and the snippet read: equal for equal queries only.
	 */
	public function fingerprint(): string
	{
		return serialize([$this->terms, $this->phraseWords]);
	}

	/**
	 * @return list<Term>
	 */
	public function terms(): array
	{
		return $this->terms;
	}

	/**
	 * Normalized whole words of the query in the order they were typed, one per query word.
	 *
	 * @return list<string>
	 */
	public function phraseWords(): array
	{
		return $this->phraseWords;
	}

	/**
	 * The term a normalized word of a text counts for: an equal word first, then the term whose base
	 * or typed prefix is the longest start of the word. A word that starts with a base counts only as a form
	 * of the query word: past their common part, neither has more than FORM_TAIL_LENGTH letters left.
	 */
	public function matchTerm(string $word): ?int
	{
		if (isset($this->termByWord[$word]))
		{
			return $this->termByWord[$word];
		}

		$match = null;
		$matchLength = 0;
		foreach ($this->terms as $index => $term)
		{
			$start = match (true)
			{
				$term['prefix'] && str_starts_with($word, $term['word']) => $term['word'],
				$term['base'] !== null
					&& str_starts_with($word, $term['base'])
					&& self::isForm($word, $term['word']) => $term['base'],
				default => null,
			};

			if ($start !== null && strlen($start) > $matchLength)
			{
				$match = $index;
				$matchLength = strlen($start);
			}
		}

		return $match;
	}

	private static function isForm(string $word, string $termWord): bool
	{
		$wordLetters = mb_str_split($word);
		$termLetters = mb_str_split($termWord);
		$common = 0;
		$shorter = min(count($wordLetters), count($termLetters));
		while ($common < $shorter && $wordLetters[$common] === $termLetters[$common])
		{
			$common++;
		}

		return
			count($wordLetters) - $common <= self::FORM_TAIL_LENGTH
			&& count($termLetters) - $common <= self::FORM_TAIL_LENGTH;
	}
}
