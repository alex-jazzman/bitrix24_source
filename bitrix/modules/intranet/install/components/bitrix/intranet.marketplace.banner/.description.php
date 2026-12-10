<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\Localization\Loc;

Loc::loadMessages(__FILE__);

$arComponentDescription = [
	'NAME' => Loc::getMessage('INTRANET_MARKETPLACE_BANNER_COMPONENT_NAME'),
	'DESCRIPTION' => Loc::getMessage('INTRANET_MARKETPLACE_BANNER_COMPONENT_DESCRIPTION'),
	'PATH' => [
		'ID' => 'intranet',
	],
];
