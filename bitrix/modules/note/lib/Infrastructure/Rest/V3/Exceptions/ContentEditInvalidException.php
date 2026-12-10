<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Rest\V3\Exceptions;

class ContentEditInvalidException extends ContentException
{
	protected const STATUS = '400 Bad Request';

	public function getRegistryCode(): string
	{
		return 'NOTE_CONTENT_EDIT_INVALID';
	}

	protected function getMessagePhraseCode(): string
	{
		return 'NOTE_REST_V3_EXCEPTION_CONTENTEDITINVALIDEXCEPTION_MSG';
	}
}
