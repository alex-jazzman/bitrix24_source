<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Exceptions;

/**
 * A document copy was refused or failed. The reason decides what the caller is told: the original cannot be
 * copied from where it is now, the content is past the limits of a document, the sent content contradicts
 * its own attachments, another write holds the branch, or the copy broke midway.
 */
final class DocumentDuplicateException extends \RuntimeException
{
	public const REASON_NOT_ALLOWED = 'NOT_ALLOWED';
	public const REASON_TOO_LARGE = 'TOO_LARGE';
	public const REASON_CONTENT_REJECTED = 'CONTENT_REJECTED';
	public const REASON_BRANCH_BUSY = 'BRANCH_BUSY';
	public const REASON_FAILED = 'FAILED';

	private const REASONS = [
		self::REASON_NOT_ALLOWED,
		self::REASON_TOO_LARGE,
		self::REASON_CONTENT_REJECTED,
		self::REASON_BRANCH_BUSY,
		self::REASON_FAILED,
	];

	public function __construct(private readonly string $reason, string $message = '', ?\Throwable $previous = null)
	{
		if (!in_array($reason, self::REASONS, true))
		{
			throw new \InvalidArgumentException('Unknown document duplicate reason: ' . $reason);
		}

		parent::__construct($message !== '' ? $message : 'Document duplicate: ' . $reason, 0, $previous);
	}

	public function getReason(): string
	{
		return $this->reason;
	}
}
