<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Rest\V3\Exceptions;

/**
 * The code of note.document.update for a text over the limit, with the limit and the field of the request in
 * `error.details`.
 */
class ContentMarkdownTooLargeException extends MarkdownTooLargeException
{
	public function __construct(
		private readonly int $limit,
		private readonly ?string $field = null,
		?\Throwable $previous = null,
	)
	{
		parent::__construct($limit, $previous);
	}

	protected function getMessagePhraseCode(): string
	{
		return 'NOTE_REST_V3_EXCEPTION_CONTENTMARKDOWNTOOLARGEEXCEPTION_MSG';
	}

	public function output(?string $responseLanguage = null): array
	{
		$output = parent::output($responseLanguage);
		$output['details'] = ['limit' => $this->limit];
		if ($this->field !== null)
		{
			$output['details']['field'] = $this->field;
		}

		return $output;
	}
}
