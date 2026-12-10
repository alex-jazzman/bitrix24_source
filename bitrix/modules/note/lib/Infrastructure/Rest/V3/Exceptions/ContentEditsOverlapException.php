<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Rest\V3\Exceptions;

class ContentEditsOverlapException extends ContentException
{
	protected const STATUS = '400 Bad Request';

	public function getRegistryCode(): string
	{
		return 'NOTE_CONTENT_EDITS_OVERLAP';
	}

	protected function getMessagePhraseCode(): string
	{
		return 'NOTE_REST_V3_EXCEPTION_CONTENTEDITSOVERLAPEXCEPTION_MSG';
	}
}
