<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Controller\ActionFilter;

use Bitrix\Main\Localization\Loc;
use Bitrix\Note\Infrastructure\Controller\ErrorCodeDictionary;

/**
 * Files converted into an article. A conversion may take half a minute and download twenty pictures; the lock of the
 * controller runs one at a time for a user, this caps how many follow one another.
 */
class ArticleImportRateLimiter extends UserRateLimiter
{
	public const ERROR_CODE = ErrorCodeDictionary::ARTICLE_IMPORT_RATE_LIMIT;
	public const OPTION_LIMIT = 'article_import_limit_per_minute';
	public const DEFAULT_LIMIT = 10;

	protected function getLimit(): int
	{
		return $this->getLimitOption(self::OPTION_LIMIT, self::DEFAULT_LIMIT);
	}

	protected function getStorageKeyPrefix(): string
	{
		return 'note.article_import.rate_limit.';
	}

	protected function getErrorCode(): string
	{
		return self::ERROR_CODE;
	}

	protected function getErrorMessage(): string
	{
		return (string)Loc::getMessage(self::ERROR_CODE);
	}

	protected function getLoggerId(): string
	{
		return 'note.article_import_rate_limiter';
	}

	protected function getLogSubject(): string
	{
		return 'Article import';
	}
}
