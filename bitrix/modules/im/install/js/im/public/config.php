<?php
if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true)
{
	die();
}

$isV2Enabled = false;
if (\Bitrix\Main\Loader::includeModule('im'))
{
	$isV2Enabled = !\Bitrix\Im\Settings::isLegacyChatActivated();
}

$isCallInstalled = \Bitrix\Main\Loader::includeModule('call');
$isSyncPrimaryCallEnabled = (
	$isCallInstalled
	&& method_exists(\Bitrix\Call\Settings::class, 'isSyncPrimaryCallEnabled')
	&& \Bitrix\Call\Settings::isSyncPrimaryCallEnabled()
);
$isSyncCallEnabled = (
	$isCallInstalled
	&& method_exists(\Bitrix\Call\Settings::class, 'isSyncCallEnabled')
	&& \Bitrix\Call\Settings::isSyncCallEnabled()
);

return [
	'js' => [
		'./dist/public.bundle.js',
	],
	'rel' => [
		'main.core',
		'main.core.events',
	],
	'settings' => [
		'v2enabled' => $isV2Enabled,
		'syncPrimaryCallEnabled' => $isSyncPrimaryCallEnabled,
		'syncCallEnabled' => $isSyncCallEnabled,
	],
	'skip_core' => false,
];