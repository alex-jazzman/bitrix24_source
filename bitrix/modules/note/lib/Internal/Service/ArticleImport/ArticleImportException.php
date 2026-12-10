<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\ArticleImport;

/**
 * Why a file could not be turned into an article. The code is what the user is told; the message is for logs.
 */
final class ArticleImportException extends \RuntimeException
{
	public const UNSUPPORTED = 'UNSUPPORTED';
	public const TOO_LARGE = 'TOO_LARGE';
	public const RESULT_TOO_LARGE = 'RESULT_TOO_LARGE';
	public const DAMAGED = 'DAMAGED';
	public const PASSWORD = 'PASSWORD';
	public const EMPTY = 'EMPTY';
	public const BUSY = 'BUSY';
	/** The portal lacks what the format is read with: the file itself may be fine. */
	public const UNAVAILABLE = 'UNAVAILABLE';
	/** The server failed on the way, not the file: nothing the user did explains it. */
	public const FAILED = 'FAILED';

	public function __construct(private readonly string $errorCode, string $message = '')
	{
		parent::__construct($message === '' ? $errorCode : $message);
	}

	public function getErrorCode(): string
	{
		return $this->errorCode;
	}
}
