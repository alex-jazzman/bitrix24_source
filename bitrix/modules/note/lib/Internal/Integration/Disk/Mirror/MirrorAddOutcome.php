<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Integration\Disk\Mirror;

/**
 * What adding a mirror object ended with. A refusal of the portal's format policy is told apart from any other
 * failure: it will refuse the next file of the same kind too, so the caller may stop asking for this hit.
 */
final readonly class MirrorAddOutcome
{
	public const ADDED = 'added';
	public const FORMAT_RESTRICTED = 'format_restricted';
	public const FAILED = 'failed';

	private function __construct(
		public string $status,
		public ?int $objectId,
	) {}

	public static function added(int $objectId): self
	{
		return new self(self::ADDED, $objectId);
	}

	public static function formatRestricted(): self
	{
		return new self(self::FORMAT_RESTRICTED, null);
	}

	public static function failed(): self
	{
		return new self(self::FAILED, null);
	}

	public function isAdded(): bool
	{
		return $this->status === self::ADDED;
	}
}
