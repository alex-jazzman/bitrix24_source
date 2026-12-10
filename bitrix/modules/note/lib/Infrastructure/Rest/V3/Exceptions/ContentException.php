<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Rest\V3\Exceptions;

use Bitrix\Rest\V3\Exception\RestException;
use Bitrix\Rest\V3\Exception\SkipWriteToLogException;

/**
 * A refusal of a content method the caller can act on. What the caller needs to act on it comes in `error.details`.
 */
abstract class ContentException extends RestException implements SkipWriteToLogException
{
	/**
	 * @param array<string, mixed> $details
	 */
	public function __construct(
		private readonly array $details = [],
		?\Throwable $previous = null,
	)
	{
		parent::__construct($previous);
	}

	/**
	 * @return array<string, mixed>
	 */
	public function getDetails(): array
	{
		return $this->details;
	}

	public function output(?string $responseLanguage = null): array
	{
		$output = parent::output($responseLanguage);
		if ($this->details !== [])
		{
			$output['details'] = $this->details;
		}

		return $output;
	}
}
