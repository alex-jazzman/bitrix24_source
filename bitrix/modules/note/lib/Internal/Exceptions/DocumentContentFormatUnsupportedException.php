<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Exceptions;

/**
 * The content of the document is stored in a format the server-side content engine does not read
 * (the legacy `json`).
 */
final class DocumentContentFormatUnsupportedException extends \RuntimeException
{
	public function __construct(private readonly string $contentFormat, ?\Throwable $previous = null)
	{
		parent::__construct('Unsupported content format: ' . $contentFormat, 0, $previous);
	}

	public function getContentFormat(): string
	{
		return $this->contentFormat;
	}
}
