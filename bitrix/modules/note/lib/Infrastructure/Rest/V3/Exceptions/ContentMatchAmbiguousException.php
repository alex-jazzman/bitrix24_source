<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Rest\V3\Exceptions;

class ContentMatchAmbiguousException extends ContentException
{
	protected const STATUS = '409 Conflict';

	public function getRegistryCode(): string
	{
		return 'NOTE_CONTENT_MATCH_AMBIGUOUS';
	}

	protected function getMessagePhraseCode(): string
	{
		return 'NOTE_REST_V3_EXCEPTION_CONTENTMATCHAMBIGUOUSEXCEPTION_MSG';
	}

	protected function getMessagePhraseReplacement(): ?array
	{
		return ['#MATCHES#' => (string)($this->getDetails()['matches'] ?? 0)];
	}
}
