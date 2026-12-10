<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Search;

use Bitrix\Main\Application;
use Bitrix\Main\DB\Ddl\DbType;

/**
 * Expressions for MATCH ... AGAINST (... IN BOOLEAN MODE) on MySQL and for to_tsquery('english', ...) on PostgreSQL.
 * They are not SQL-escaped; terms reach them only as FULLTEXT tokens, so no operator of the query gets through.
 *
 * @psalm-import-type Term from ParsedQuery
 */
final class FulltextQueryBuilder
{
	private const RESCUE_PREFIX_LENGTH = 5;
	private const RESCUE_MIN_WORD_LENGTH = self::RESCUE_PREFIX_LENGTH + 2;

	private readonly DbType $dbType;

	public function __construct(?DbType $dbType = null)
	{
		$this->dbType = $dbType ?? DbType::getByConnectionType(Application::getConnection()->getType());
	}

	public function anyWord(ParsedQuery $query): string
	{
		$forms = [];
		foreach ($query->terms() as $term)
		{
			$forms = [...$forms, ...$this->forms($term)];
		}

		return $this->any(array_values(array_unique($forms)));
	}

	/**
	 * Every indexable word of the query required, each by any of its forms: the condition REST has always listed by.
	 */
	public function allWords(ParsedQuery $query): string
	{
		$groups = [];
		foreach ($query->terms() as $term)
		{
			$forms = $this->forms($term);
			if ($forms !== [])
			{
				$groups[] = '(' . $this->any($forms) . ')';
			}
		}

		if ($this->dbType === DbType::PostgreSql)
		{
			return implode(' & ', $groups);
		}

		return implode(' ', array_map(static fn(string $group): string => '+' . $group, $groups));
	}

	/**
	 * @param Term $term
	 */
	public function term(array $term): string
	{
		$forms = $this->forms($term);
		if ($this->dbType === DbType::PostgreSql && count($forms) > 1)
		{
			return '(' . $this->any($forms) . ')';
		}

		return $this->any($forms);
	}

	/**
	 * The word of a term with a base as a whole, as typed and normalized; a word still being typed as a prefix.
	 * Empty for a term the index cannot see and for one without a base, which term() finds as it is.
	 *
	 * @param Term $term
	 */
	public function whole(array $term): string
	{
		if (!$term['indexable'] || $term['base'] === null)
		{
			return '';
		}

		$forms = [];
		foreach (array_unique([$term['typed'], $term['word']]) as $spelling)
		{
			$forms[] = $term['prefix'] ? $spelling . $this->prefixMark() : $spelling;
		}

		if ($this->dbType === DbType::PostgreSql && count($forms) > 1)
		{
			return '(' . $this->any($forms) . ')';
		}

		return $this->any($forms);
	}

	public function phrase(ParsedQuery $query): string
	{
		$indexable = [];
		foreach ($query->terms() as $term)
		{
			$indexable[$term['word']] = $term['indexable'];
		}

		$words = array_values(array_filter(
			$query->phraseWords(),
			static fn(string $word): bool => $indexable[$word] ?? false,
		));
		if (count($words) < 2)
		{
			return '';
		}

		return $this->dbType === DbType::PostgreSql
			? implode(' <-> ', $words)
			: '"' . implode(' ', $words) . '"';
	}

	/**
	 * Letters-only words long enough for a typo after the fifth letter, searched by their first five letters.
	 *
	 * @param list<Term> $terms
	 */
	public function rescue(array $terms): string
	{
		$forms = [];
		foreach ($terms as $term)
		{
			if (
				!$term['indexable']
				|| mb_strlen($term['word']) < self::RESCUE_MIN_WORD_LENGTH
				|| !preg_match('/^\p{L}+$/u', $term['word'])
			)
			{
				continue;
			}

			foreach ([$term['typed'], $term['word']] as $spelling)
			{
				$forms[] = mb_substr($spelling, 0, self::RESCUE_PREFIX_LENGTH) . $this->prefixMark();
			}
		}

		return $this->any(array_values(array_unique($forms)));
	}

	/**
	 * The forms of anyWord() followed by the starts of rescue() for $terms, each once; empty when rescue() is.
	 *
	 * @param list<Term> $terms
	 */
	public function rescueAnyWord(ParsedQuery $query, array $terms): string
	{
		$rescue = $this->rescue($terms);
		if ($rescue === '')
		{
			return '';
		}

		// A form is a FULLTEXT token, at most with a prefix mark, so no form holds the separator.
		$separator = $this->dbType === DbType::PostgreSql ? ' | ' : ' ';
		$anyWord = $this->anyWord($query);
		$forms = $anyWord === '' ? [] : explode($separator, $anyWord);

		return $this->any(array_values(array_unique([...$forms, ...explode($separator, $rescue)])));
	}

	/**
	 * Each spelling (as typed and normalized) by its base as a prefix; without a base, whole or as a prefix.
	 * On PostgreSQL a Latin word also goes whole before its base: to_tsquery meets the english stem of the index.
	 *
	 * @param Term $term
	 * @return list<string>
	 */
	private function forms(array $term): array
	{
		if (!$term['indexable'])
		{
			return [];
		}

		$withWhole = $term['base'] === null
			|| ($this->dbType === DbType::PostgreSql && preg_match('/^\p{Latin}+$/u', $term['word']) === 1);

		$forms = [];
		foreach (array_unique([$term['typed'], $term['word']]) as $spelling)
		{
			if ($withWhole)
			{
				$forms[] = $term['prefix'] ? $spelling . $this->prefixMark() : $spelling;
			}
			if ($term['base'] !== null)
			{
				$forms[] = mb_substr($spelling, 0, mb_strlen($term['base'])) . $this->prefixMark();
			}
		}

		return array_values(array_unique($forms));
	}

	/**
	 * @param list<string> $forms
	 */
	private function any(array $forms): string
	{
		return implode($this->dbType === DbType::PostgreSql ? ' | ' : ' ', $forms);
	}

	private function prefixMark(): string
	{
		return $this->dbType === DbType::PostgreSql ? ':*' : '*';
	}
}
