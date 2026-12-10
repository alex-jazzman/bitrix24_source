<?php

use Bitrix\Disk\Configuration;
use Bitrix\Disk\Internal\Service\Audit\AuditAccessService;
use Bitrix\Main\DI\ServiceLocator;
use Bitrix\Main\Loader;

require($_SERVER['DOCUMENT_ROOT'] . '/bitrix/header.php');

/** @var CMain $APPLICATION */
global $APPLICATION;

if (
	!Loader::includeModule('disk')
	|| !Configuration::isAuditFeatureEnabled()
	|| !ServiceLocator::getInstance()->get(AuditAccessService::class)->isAdmin()
)
{
	ShowError(GetMessage('ACCESS_DENIED'));
	require($_SERVER['DOCUMENT_ROOT'] . '/bitrix/footer.php');

	return;
}

$APPLICATION->IncludeComponent(
	'bitrix:disk.audit.log',
	'',
	[],
);

require($_SERVER['DOCUMENT_ROOT'] . '/bitrix/footer.php');
