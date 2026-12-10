<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Search;

final class SearchTextAnalyzer
{
	private const MIN_INDEXABLE_LENGTH = 3;
	private const BASE_MIN_SOURCE_LENGTH = 5;
	private const BASE_MIN_LENGTH = 4;
	private const BASE_TAIL_LENGTH = 3;

	private const WORD_PATTERN = '/[\p{L}\p{N}]+(?:[_\-.+][\p{L}\p{N}]+)*/u';
	private const SEPARATOR_PATTERN = '/[_\-.+]+/u';
	private const CASE_AND_DIGIT_BOUNDARY = '(?<=\p{Ll})(?=\p{Lu})|(?<=\p{L})(?=\p{N})|(?<=\p{N})(?=\p{L})';
	private const CASE_AND_DIGIT_BOUNDARY_PATTERN = '/' . self::CASE_AND_DIGIT_BOUNDARY . '/u';
	// A token with forms besides its whole: a separator or a boundary inside it.
	private const COMPOUND_TOKEN_PATTERN = '/[_\-.+]|' . self::CASE_AND_DIGIT_BOUNDARY . '/u';
	// A token as the MySQL FULLTEXT parser splits it: the underscore stays inside the word.
	private const FULLTEXT_TOKEN_PATTERN = '/[\p{L}\p{N}_]+/u';

	/** MySQL INFORMATION_SCHEMA.INNODB_FT_DEFAULT_STOPWORD. */
	private const INNODB_STOPWORDS = [
		'a', 'about', 'an', 'are', 'as', 'at', 'be', 'by', 'com', 'de', 'en', 'for', 'from', 'how', 'i', 'in', 'is',
		'it', 'la', 'of', 'on', 'or', 'that', 'the', 'this', 'to', 'was', 'what', 'when', 'where', 'who', 'will',
		'with', 'und', 'www',
	];

	/** PostgreSQL tsearch_data/english.stop. */
	private const POSTGRESQL_ENGLISH_STOPWORDS = [
		'i', 'me', 'my', 'myself', 'we', 'our', 'ours', 'ourselves', 'you', 'your', 'yours', 'yourself', 'yourselves',
		'he', 'him', 'his', 'himself', 'she', 'her', 'hers', 'herself', 'it', 'its', 'itself', 'they', 'them', 'their',
		'theirs', 'themselves', 'what', 'which', 'who', 'whom', 'this', 'that', 'these', 'those', 'am', 'is', 'are',
		'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'having', 'do', 'does', 'did', 'doing', 'a', 'an',
		'the', 'and', 'but', 'if', 'or', 'because', 'as', 'until', 'while', 'of', 'at', 'by', 'for', 'with', 'about',
		'against', 'between', 'into', 'through', 'during', 'before', 'after', 'above', 'below', 'to', 'from', 'up',
		'down', 'in', 'out', 'on', 'off', 'over', 'under', 'again', 'further', 'then', 'once', 'here', 'there', 'when',
		'where', 'why', 'how', 'all', 'any', 'both', 'each', 'few', 'more', 'most', 'other', 'some', 'such', 'no',
		'nor', 'not', 'only', 'own', 'same', 'so', 'than', 'too', 'very', 's', 't', 'can', 'will', 'just', 'don',
		'should', 'now',
	];

	private ?array $stopwords = null;

	public function normalize(string $text): string
	{
		return str_replace('ё', 'е', mb_strtolower($text));
	}

	/**
	 * An identifier gives its whole token followed by its parts:
	 * note_document -> note_document, note, document; DocumentSearch -> documentsearch, document, search.
	 * A whole with separators is also joined without them: Wi-Fi -> wi-fi, wifi, wi, fi.
	 *
	 * @return list<string>
	 */
	public function words(string $text): array
	{
		return $this->wordsAndTokens($text)[0];
	}

	/**
	 * The words of words() and the whole tokens normalized as normalize() does, both from one pass over the text.
	 *
	 * @return array{list<string>, list<string>}
	 */
	public function wordsAndTokens(string $text): array
	{
		$tokens = $this->tokens($text);
		if ($tokens === [])
		{
			return [[], []];
		}

		// No token holds a line break, which ends the casing context (final sigma) as the end of a token does.
		$normalized = explode("\n", $this->normalize(implode("\n", $tokens)));
		$compound = preg_grep(self::COMPOUND_TOKEN_PATTERN, $tokens);
		if ($compound === [])
		{
			return [$normalized, $normalized];
		}

		$words = [];
		foreach ($normalized as $index => $word)
		{
			if (!isset($compound[$index]))
			{
				$words[] = $word;

				continue;
			}

			foreach ($this->tokenForms($compound[$index]) as $form)
			{
				$words[] = $this->normalize($form);
			}
		}

		return [$words, $normalized];
	}

	/**
	 * @return list<string>
	 */
	public function tokens(string $text): array
	{
		preg_match_all(self::WORD_PATTERN, $text, $matches);

		return $matches[0] ?? [];
	}

	/**
	 * The forms of words() for one token, lowercased but with "ё" kept.
	 *
	 * @return list<string>
	 */
	public function tokenForms(string $token): array
	{
		$whole = mb_strtolower($token);
		$forms = [$whole];

		$pieces = preg_split(self::SEPARATOR_PATTERN, $token, -1, PREG_SPLIT_NO_EMPTY);
		$joined = mb_strtolower(implode('', $pieces));
		if ($joined !== $whole)
		{
			$forms[] = $joined;
		}

		$parts = $this->splitParts($pieces);
		if (count($parts) < 2)
		{
			return $forms;
		}

		foreach ($parts as $part)
		{
			$part = mb_strtolower($part);
			if ($part !== $whole && $part !== $joined)
			{
				$forms[] = $part;
			}
		}

		return $forms;
	}

	public function base(string $word): ?string
	{
		$length = mb_strlen($word);
		if ($length < self::BASE_MIN_SOURCE_LENGTH || !preg_match('/^\p{L}+$/u', $word))
		{
			return null;
		}

		return mb_substr($word, 0, max(self::BASE_MIN_LENGTH, $length - self::BASE_TAIL_LENGTH));
	}

	/**
	 * The index core is shared by MySQL and PostgreSQL, so a stopword of either one is not indexable.
	 */
	public function isIndexable(string $word): bool
	{
		if (mb_strlen($word) < self::MIN_INDEXABLE_LENGTH)
		{
			return false;
		}

		$this->stopwords ??= array_flip(array_merge(self::INNODB_STOPWORDS, self::POSTGRESQL_ENGLISH_STOPWORDS));

		return !isset($this->stopwords[$word]);
	}

	public function isFulltextToken(string $word): bool
	{
		return preg_match('/^[\p{L}\p{N}_]+$/u', $word) === 1;
	}

	/**
	 * Normalized forms and identifier parts that FULLTEXT does not find in the lowercased text itself.
	 */
	public function indexTail(string $text): string
	{
		preg_match_all(self::FULLTEXT_TOKEN_PATTERN, mb_strtolower($text), $matches);
		$present = array_flip($matches[0]);

		$tail = [];
		foreach ($this->words($text) as $word)
		{
			if (
				isset($present[$word])
				|| isset($tail[$word])
				|| !$this->isIndexable($word)
				// A whole joined by "-", "." or "+" is not a single FULLTEXT token; its parts are.
				|| !$this->isFulltextToken($word)
			)
			{
				continue;
			}

			$tail[$word] = true;
		}

		return implode(' ', array_keys($tail));
	}

	public function titleTerms(string $title): string
	{
		return implode(' ', $this->words($title));
	}

	/**
	 * @param list<string> $pieces
	 * @return list<string>
	 */
	private function splitParts(array $pieces): array
	{
		$parts = [];
		foreach ($pieces as $piece)
		{
			foreach (preg_split(self::CASE_AND_DIGIT_BOUNDARY_PATTERN, $piece, -1, PREG_SPLIT_NO_EMPTY) as $part)
			{
				$parts[] = $part;
			}
		}

		return $parts;
	}
}
