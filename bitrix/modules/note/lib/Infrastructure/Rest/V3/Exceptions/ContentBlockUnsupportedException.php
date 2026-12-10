<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Rest\V3\Exceptions;

class ContentBlockUnsupportedException extends ContentException
{
	protected const STATUS = '409 Conflict';

	public function getRegistryCode(): string
	{
		return 'NOTE_CONTENT_BLOCK_UNSUPPORTED';
	}

	protected function getMessagePhraseCode(): string
	{
		return 'NOTE_REST_V3_EXCEPTION_CONTENTBLOCKUNSUPPORTEDEXCEPTION_MSG';
	}

	protected function getMessagePhraseReplacement(): ?array
	{
		return [
			'#NODE_TYPE#' => (string)($this->getDetails()['nodeType'] ?? ''),
			'#INDEX#' => (string)($this->getDetails()['blockIndex'] ?? 0),
		];
	}
}
