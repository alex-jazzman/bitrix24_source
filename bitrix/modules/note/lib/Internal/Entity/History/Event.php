<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Entity\History;

use Bitrix\Main\Entity\EntityInterface;
use Bitrix\Main\Type\DateTime;

/**
 * A fact-only history record (b_note_event): no DETAILS/payload. VERSION_ID and
 * RESTORED_FROM_VERSION_ID are structural references to version snapshots, not "detail" data:
 * the latter names the version a restore took its content from and is set by that path only.
 * RESTORED_FROM_CREATED_AT keeps when that version was made: versions expire, events stay, and the
 * feed still names the source of a restore by its date.
 */
final class Event implements EntityInterface
{
	public function __construct(
		private readonly ?int $id,
		private readonly string $scope,
		private readonly int $entityId,
		private readonly string $eventType,
		private readonly ?int $userId,
		private readonly ?int $versionId,
		private readonly DateTime $createdAt,
		private readonly ?Source $source = null,
		private readonly ?int $restoredFromVersionId = null,
		private readonly ?DateTime $restoredFromCreatedAt = null,
	) {}

	public static function create(
		string $scope,
		int $entityId,
		string $eventType,
		?int $userId,
		?int $versionId = null,
		?Source $source = null,
		?int $restoredFromVersionId = null,
		?DateTime $restoredFromCreatedAt = null,
	): self
	{
		return new self(
			null,
			$scope,
			$entityId,
			$eventType,
			$userId,
			$versionId,
			new DateTime(),
			$source,
			$restoredFromVersionId,
			$restoredFromCreatedAt,
		);
	}

	/**
	 * Same as create() but with an explicit CREATED_AT — used to register events with a
	 * historical timestamp (e.g. the lazy 'created' backfill for pre-history documents).
	 */
	public static function createAt(
		string $scope,
		int $entityId,
		string $eventType,
		?int $userId,
		?int $versionId,
		DateTime $createdAt,
		?Source $source = null,
	): self
	{
		return new self(null, $scope, $entityId, $eventType, $userId, $versionId, $createdAt, $source);
	}

	public function getId(): ?int
	{
		return $this->id;
	}

	public function getScope(): string
	{
		return $this->scope;
	}

	public function getEntityId(): int
	{
		return $this->entityId;
	}

	public function getEventType(): string
	{
		return $this->eventType;
	}

	public function getUserId(): ?int
	{
		return $this->userId;
	}

	public function getVersionId(): ?int
	{
		return $this->versionId;
	}

	public function getCreatedAt(): DateTime
	{
		return $this->createdAt;
	}

	public function getSource(): ?Source
	{
		return $this->source;
	}

	public function getRestoredFromVersionId(): ?int
	{
		return $this->restoredFromVersionId;
	}

	public function getRestoredFromCreatedAt(): ?DateTime
	{
		return $this->restoredFromCreatedAt;
	}
}
