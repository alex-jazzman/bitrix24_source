<?php

if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true)
{
	die();
}

// The asynchronous extension resolver runs in a fresh request without im/include.php.
$hasDesktopUtils = \Bitrix\Main\ModuleManager::isModuleInstalled('im');
if ($hasDesktopUtils && !CJSCore::IsExtRegistered('im_desktop_utils'))
{
	CJSCore::RegisterExt('im_desktop_utils', ['js' => '/bitrix/js/im/desktop_utils.js']);
}

return array(
	'js' => [
		'/bitrix/js/disk/document/editprocess.js',
		'/bitrix/js/disk/document/createprocess.js',
		'/bitrix/js/disk/document/local.js',
	],
	'css' => '/bitrix/js/disk/document/style.css',
	'rel' => [
		'disk',
		'disk_information_popups',
		'ui.viewer',
		...($hasDesktopUtils ? ['im_desktop_utils'] : []),
		'intranet.desktop-download',
		'disk.onlyoffice-promo-actions',
		'disk.dialog-markup',
	],
);