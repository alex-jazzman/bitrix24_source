<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Controller\ActionFilter;

use Bitrix\Main\Localization\Loc;

/** Downloads of a picture by its address. */
class RemoteImageImportRateLimiter extends UserRateLimiter
{
	public const ERROR_CODE = 'REMOTE_IMAGE_IMPORT_LIMIT_EXCEEDED';
	public const OPTION_LIMIT = 'remote_image_import_limit_per_minute';
	public const DEFAULT_LIMIT = 60;

	protected function getLimit(): int
	{
		return $this->getLimitOption(self::OPTION_LIMIT, self::DEFAULT_LIMIT);
	}

	protected function getStorageKeyPrefix(): string
	{
		return 'note.remote_image_import.rate_limit.';
	}

	protected function getErrorCode(): string
	{
		return self::ERROR_CODE;
	}

	protected function getErrorMessage(): string
	{
		return (string)Loc::getMessage('NOTE_REMOTE_IMAGE_IMPORT_RATE_LIMIT_EXCEEDED');
	}

	protected function getLoggerId(): string
	{
		return 'note.remote_image_import_rate_limiter';
	}

	protected function getLogSubject(): string
	{
		return 'Remote image import';
	}
}
