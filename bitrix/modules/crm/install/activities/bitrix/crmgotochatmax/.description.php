<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;

$arActivityDescription = [
	'NAME' => Loc::getMessage('BP_CRM_GO_TO_CHAT_MAX_NAME'),
	'DESCRIPTION' => Loc::getMessage('BP_CRM_GO_TO_CHAT_MAX_DESCRIPTION'),
	'TYPE' => ['activity', 'robot_activity'],
	'CLASS' => 'CrmGoToChatMax',
	'JSCLASS' => 'BizProcActivity',
	'CATEGORY' => [
		'ID' => 'document',
		'OWN_ID' => 'crm',
		'OWN_NAME' => 'CRM',
	],
	'FILTER' => [
		'INCLUDE' => [
			['crm'],
		],
	],
	'ROBOT_SETTINGS' => [
		'CATEGORY' => 'client',
		'GROUP' => ['clientCommunication'],
		'SORT' => 1352,
	],
];

if (Loader::includeModule('crm'))
{
	$canUseNotifications = (
		\Bitrix\Crm\Integration\NotificationsManager::canUse()
		&& !\Bitrix\Crm\Settings\Crm::isBox()
		&& \Bitrix\Crm\Integration\ImConnector\Openlines::getInstance()->isAllowedInPortalRegion('max')
	);

	if (!$canUseNotifications)
	{
		$arActivityDescription['EXCLUDED'] = true;
	}
}
