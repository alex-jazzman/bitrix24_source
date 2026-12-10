<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit\Exception;

/**
 * Base of all content-edit errors. \Exception::getCode() is final and int-only, so the string
 * error code is exposed through getErrorCode().
 */
abstract class EditException extends \RuntimeException
{
	/**
	 * @param array<string, scalar|array<array-key, mixed>|null> $context data for the REST error response
	 */
	final public function __construct(
		private readonly string $errorCode,
		string $message,
		private readonly array $context = [],
		?\Throwable $previous = null,
	)
	{
		parent::__construct($message, 0, $previous);
	}

	/**
	 * Same error with the position of the failed edit in the request added to the context.
	 */
	public function withEditIndex(int $editIndex): static
	{
		return new static(
			$this->errorCode,
			$this->getMessage(),
			$this->context + ['editIndex' => $editIndex],
			$this,
		);
	}

	public function getErrorCode(): string
	{
		return $this->errorCode;
	}

	/**
	 * @return array<string, scalar|array<array-key, mixed>|null>
	 */
	public function getContext(): array
	{
		return $this->context;
	}
}
