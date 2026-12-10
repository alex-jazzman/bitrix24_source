<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Integration\Disk\Mirror;

use Bitrix\Disk\Security\SecurityContext;

/**
 * Refuses every user operation on a mirror, an administrator's too. Reading goes through the attachment to the
 * document, which asks the document connector, and writing is done by note itself on behalf of the system user,
 * which the disk does not ask the context about.
 */
final class NoteMirrorSecurityContext extends SecurityContext
{
	public function canAdd($targetId): bool
	{
		return false;
	}

	public function canChangeRights($objectId): bool
	{
		return false;
	}

	public function canChangeSettings($objectId): bool
	{
		return false;
	}

	public function canCreateWorkflow($objectId): bool
	{
		return false;
	}

	public function canDelete($objectId): bool
	{
		return false;
	}

	public function canMarkDeleted($objectId): bool
	{
		return false;
	}

	public function canMove($objectId, $targetId): bool
	{
		return false;
	}

	public function canRead($objectId): bool
	{
		return false;
	}

	public function canDownload($objectId): bool
	{
		return false;
	}

	public function canRename($objectId): bool
	{
		return false;
	}

	public function canRestore($objectId): bool
	{
		return false;
	}

	public function canShare($objectId): bool
	{
		return false;
	}

	public function canUpdate($objectId): bool
	{
		return false;
	}

	public function canStartBizProc($objectId): bool
	{
		return false;
	}

	public function getSqlExpressionForList($columnObjectId, $columnCreatedBy): string
	{
		return '1 = 0';
	}
}
