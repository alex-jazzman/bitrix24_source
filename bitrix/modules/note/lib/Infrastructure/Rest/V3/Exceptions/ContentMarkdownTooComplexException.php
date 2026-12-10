<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Rest\V3\Exceptions;

class ContentMarkdownTooComplexException extends ContentException
{
	protected const STATUS = '400 Bad Request';

	public function getRegistryCode(): string
	{
		return 'NOTE_CONTENT_MARKDOWN_TOO_COMPLEX';
	}

	protected function getMessagePhraseCode(): string
	{
		return 'NOTE_REST_V3_EXCEPTION_CONTENTMARKDOWNTOOCOMPLEXEXCEPTION_MSG';
	}
}
