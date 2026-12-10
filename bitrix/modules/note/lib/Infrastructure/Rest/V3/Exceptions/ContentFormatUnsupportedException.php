<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Rest\V3\Exceptions;

class ContentFormatUnsupportedException extends ContentException
{
	protected const STATUS = '409 Conflict';

	public function getRegistryCode(): string
	{
		return 'NOTE_CONTENT_FORMAT_UNSUPPORTED';
	}

	protected function getMessagePhraseCode(): string
	{
		return 'NOTE_REST_V3_EXCEPTION_CONTENTFORMATUNSUPPORTEDEXCEPTION_MSG';
	}
}
