<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Rest\V3\Exceptions\Mapping;

use Bitrix\Main\Command\Exception\CommandException;
use Bitrix\Main\Command\Exception\CommandValidationException;
use Bitrix\Main\Error;
use Bitrix\Note\Infrastructure\Rest\V3\Exceptions\ContentBlockUnsupportedException;
use Bitrix\Note\Infrastructure\Rest\V3\Exceptions\ContentEditInvalidException;
use Bitrix\Note\Infrastructure\Rest\V3\Exceptions\ContentEditsOverlapException;
use Bitrix\Note\Infrastructure\Rest\V3\Exceptions\ContentFormatUnsupportedException;
use Bitrix\Note\Infrastructure\Rest\V3\Exceptions\ContentLockedException;
use Bitrix\Note\Infrastructure\Rest\V3\Exceptions\ContentMarkdownTooComplexException;
use Bitrix\Note\Infrastructure\Rest\V3\Exceptions\ContentMarkdownTooLargeException;
use Bitrix\Note\Infrastructure\Rest\V3\Exceptions\ContentMatchAmbiguousException;
use Bitrix\Note\Infrastructure\Rest\V3\Exceptions\ContentMatchNotFoundException;
use Bitrix\Note\Infrastructure\Rest\V3\Exceptions\ContentPatchTooLargeException;
use Bitrix\Note\Infrastructure\Rest\V3\Exceptions\ContentTooLargeException;
use Bitrix\Note\Infrastructure\Rest\V3\Exceptions\ContentUnreadableException;
use Bitrix\Note\Internal\Collaboration\Content\Edit\EditErrorCode;
use Bitrix\Note\Internal\Collaboration\Content\Edit\Exception\EditException;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser\MarkdownTooComplexException;
use Bitrix\Note\Internal\Exceptions\CollectionNotWritableException;
use Bitrix\Note\Internal\Exceptions\DocumentArchivedException;
use Bitrix\Note\Internal\Exceptions\DocumentContentFormatUnsupportedException;
use Bitrix\Note\Internal\Exceptions\DocumentContentTooLargeException;
use Bitrix\Note\Internal\Exceptions\DocumentContentUnreadableException;
use Bitrix\Note\Internal\Exceptions\DocumentInRecycleBinException;
use Bitrix\Note\Internal\Exceptions\DocumentLockTimeoutException;
use Bitrix\Note\Internal\Exceptions\DocumentNotFoundException;
use Bitrix\Rest\V3\Exception\EntityNotFoundException;

/**
 * What a refusal of the content methods is answered with over REST. An exception that is not a refusal the caller
 * can act on is given back as it is: REST answers it as its internal error, it is not masked.
 */
final class ContentErrorMapper
{
	public const REASON_PARSE_BUDGET = 'PARSE_BUDGET';

	public function map(\Throwable $exception, int $documentId): \Throwable
	{
		if ($exception instanceof CommandValidationException)
		{
			$error = $exception->getValidationErrors()[0] ?? null;

			return $error instanceof Error
				? self::byCode((string)$error->getCode(), (array)($error->getCustomData() ?? []), $exception)
				: $exception
			;
		}

		if ($exception instanceof CommandException && $exception->getPrevious() !== null)
		{
			$exception = $exception->getPrevious();
		}

		return match (true)
		{
			// The document left the writable states between the check of the request and the lock of the edit:
			// answered the way the check answers such a document.
			$exception instanceof DocumentNotFoundException,
			$exception instanceof DocumentArchivedException,
			$exception instanceof DocumentInRecycleBinException,
			$exception instanceof CollectionNotWritableException => new EntityNotFoundException($documentId),
			$exception instanceof DocumentContentFormatUnsupportedException
				=> new ContentFormatUnsupportedException([], $exception),
			$exception instanceof DocumentContentTooLargeException => new ContentTooLargeException([], $exception),
			$exception instanceof DocumentContentUnreadableException
				=> new ContentUnreadableException([], $exception),
			$exception instanceof DocumentLockTimeoutException => new ContentLockedException([], $exception),
			$exception instanceof MarkdownTooComplexException => new ContentMarkdownTooComplexException(
				self::parseBudgetDetails($exception),
				$exception,
			),
			$exception instanceof EditException
				=> self::byCode($exception->getErrorCode(), $exception->getContext(), $exception),
			default => $exception,
		};
	}

	/**
	 * @param array<string, mixed> $details
	 */
	private static function byCode(string $code, array $details, \Throwable $exception): \Throwable
	{
		return match ($code)
		{
			EditErrorCode::EDIT_INVALID => new ContentEditInvalidException($details, $exception),
			EditErrorCode::MATCH_NOT_FOUND => new ContentMatchNotFoundException($details, $exception),
			EditErrorCode::MATCH_AMBIGUOUS => new ContentMatchAmbiguousException($details, $exception),
			EditErrorCode::EDITS_OVERLAP => new ContentEditsOverlapException($details, $exception),
			EditErrorCode::BLOCK_UNSUPPORTED => new ContentBlockUnsupportedException($details, $exception),
			EditErrorCode::MARKDOWN_TOO_LARGE => new ContentMarkdownTooLargeException(
				(int)($details['limit'] ?? 0),
				isset($details['field']) ? (string)$details['field'] : null,
				$exception,
			),
			EditErrorCode::MARKDOWN_TOO_COMPLEX => new ContentMarkdownTooComplexException($details, $exception),
			EditErrorCode::PATCH_TOO_LARGE => new ContentPatchTooLargeException($details, $exception),
			default => $exception,
		};
	}

	/**
	 * @return array<string, mixed>
	 */
	private static function parseBudgetDetails(MarkdownTooComplexException $exception): array
	{
		$details = ['reason' => self::REASON_PARSE_BUDGET];
		$context = $exception->getContext();
		if (is_int($context['editIndex'] ?? null))
		{
			$details['editIndex'] = $context['editIndex'];
		}
		if (is_int($context['limit'] ?? null))
		{
			$details['limit'] = $context['limit'];
		}

		return $details;
	}
}
