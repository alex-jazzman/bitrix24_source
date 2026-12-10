<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Controller\ActionFilter;

use Bitrix\Main\Localization\Loc;
use Bitrix\Note\Infrastructure\Controller\ErrorCodeDictionary;

/**
 * Requests to build an interactive block: each one opens a new copilot chat.
 */
class InteractiveBlockLaunchRateLimiter extends UserRateLimiter
{
	public const ERROR_CODE = ErrorCodeDictionary::INTERACTIVE_BLOCK_RATE_LIMIT;
	public const LIMIT = 5;

	protected function getLimit(): int
	{
		return self::LIMIT;
	}

	protected function getStorageKeyPrefix(): string
	{
		return 'note.interactive_block.rate_limit.';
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
		return 'note.interactive_block_rate_limiter';
	}

	protected function getLogSubject(): string
	{
		return 'Interactive block';
	}
}
