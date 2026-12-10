<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content;

/**
 * A ProseMirror tree that cannot be written into a Yjs document because the schema does not accept it.
 */
final class InvalidTreeException extends \InvalidArgumentException
{
	/**
	 * @param list<Violation> $violations
	 */
	public function __construct(string $message, public readonly array $violations = [])
	{
		parent::__construct($message);
	}

	/**
	 * @param list<Violation> $violations
	 */
	public static function fromViolations(array $violations): self
	{
		$parts = array_map(
			static fn (Violation $v): string => "{$v->message} ({$v->path})",
			$violations,
		);

		return new self('The tree does not fit the schema: ' . implode('; ', $parts), $violations);
	}
}
