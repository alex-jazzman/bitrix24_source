<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content;

/**
 * A place where a document tree does not fit the schema.
 */
final class Violation
{
	public const INVALID_NODE = 'invalid_node';
	public const UNKNOWN_NODE = 'unknown_node';
	public const UNKNOWN_MARK = 'unknown_mark';
	public const NON_CORE_NODE = 'non_core_node';
	public const NON_CORE_MARK = 'non_core_mark';
	public const UNKNOWN_ATTR = 'unknown_attr';
	public const INVALID_ATTR = 'invalid_attr';
	public const INVALID_TEXT = 'invalid_text';
	public const INVALID_CONTENT = 'invalid_content';
	public const MARK_NOT_ALLOWED = 'mark_not_allowed';
	public const MARK_CONFLICT = 'mark_conflict';

	/**
	 * @param string $path slash separated path from the validated node, `/content/2/content/0`
	 */
	public function __construct(
		public readonly string $code,
		public readonly string $message,
		public readonly string $path = '',
	)
	{
	}
}
