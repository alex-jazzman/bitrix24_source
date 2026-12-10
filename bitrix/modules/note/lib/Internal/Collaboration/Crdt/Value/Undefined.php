<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Value;

/**
 * The `undefined` value of the `any` format: not the same thing as null.
 */
final class Undefined
{
	private static ?self $instance = null;

	private function __construct()
	{
	}

	public static function instance(): self
	{
		return self::$instance ??= new self();
	}
}
