<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Search;

use Bitrix\Note\Public\Provider\Param\Search\SearchLimits;

final class SearchQueryParser
{
	private const SHORT_PREFIX_MAX_LENGTH = 4;

	private readonly SearchTextAnalyzer $analyzer;

	public function __construct(?SearchTextAnalyzer $analyzer = null)
	{
		$this->analyzer = $analyzer ?? new SearchTextAnalyzer();
	}

	public function parse(string $raw): ParsedQuery
	{
		$text = mb_substr(ltrim($raw), 0, SearchLimits::MAX_QUERY_LENGTH);
		$typingLast = !preg_match('/\s$/u', $text);
		$tokens = $this->analyzer->tokens($text);
		$lastToken = count($tokens) - 1;

		$terms = [];
		$termIndex = [];
		$phraseWords = [];
		foreach ($tokens as $tokenIndex => $token)
		{
			$isTyping = $typingLast && $tokenIndex === $lastToken;
			foreach ($this->analyzer->tokenForms($token) as $formIndex => $typed)
			{
				$word = $this->analyzer->normalize($typed);
				if ($formIndex === 0)
				{
					$phraseWords[] = $word;
				}

				$length = mb_strlen($word);
				$prefix = $length >= SearchLimits::MIN_TOKEN_LENGTH
					&& ($isTyping || $length <= self::SHORT_PREFIX_MAX_LENGTH);
				if (isset($termIndex[$word]))
				{
					$terms[$termIndex[$word]]['prefix'] = $terms[$termIndex[$word]]['prefix'] || $prefix;
					continue;
				}

				$termIndex[$word] = count($terms);
				$terms[] = [
					'typed' => $typed,
					'word' => $word,
					'base' => $this->analyzer->base($word),
					'prefix' => $prefix,
					'indexable' => $this->analyzer->isIndexable($word) && $this->analyzer->isFulltextToken($word),
				];
			}
		}

		return new ParsedQuery($terms, $phraseWords);
	}
}
