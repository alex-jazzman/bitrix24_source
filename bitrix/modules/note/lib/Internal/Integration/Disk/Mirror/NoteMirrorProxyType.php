<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Integration\Disk\Mirror;

use Bitrix\Disk\ProxyType\Base;
use Bitrix\Main\Localization\Loc;
use Bitrix\Note\Internal\Service\App\AppBootstrapContext;

/**
 * Type of the storage the hidden mirrors of note files live in. Nobody opens it: a mirror is reached only
 * through its attachment to a document, so the security context refuses everything, and the urls exist only
 * for the disk volume page, which lists every storage of the portal.
 */
final class NoteMirrorProxyType extends Base
{
	public function getSecurityContextByUser($user): NoteMirrorSecurityContext
	{
		return new NoteMirrorSecurityContext($user);
	}

	public function getStorageBaseUrl(): string
	{
		return AppBootstrapContext::DEFAULT_ROUTER_BASE;
	}

	public function getEntityImageSrc($width, $height): string
	{
		return '';
	}

	public function getEntityTitle(): string
	{
		return (string)Loc::getMessage('NOTE_DISK_MIRROR_STORAGE_TITLE');
	}

	public function getTitle(): string
	{
		return $this->getEntityTitle();
	}
}
