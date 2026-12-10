<?php

use Bitrix\Main\ModuleManager;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

$config = [
	'js' => './dist/comment-text-editor.bundle.js',
	'css' => './dist/comment-text-editor.bundle.css',
	'rel' => [
		'main.core',
		'main.popup',
		'ui.icon-set.editor',
		'ui.rich-text-area',
		'ui.text-editor',
		'ui.uploader.core',
		'ui.vue3',
	],
	'skip_core' => false,
	'lang' => [
		'/bitrix/modules/crm/install/js/crm/timeline/menubar/config.php',
	],
];

if (ModuleManager::isModuleInstalled('disk'))
{
	$config['rel'][] = 'disk.rich-text-area';
}

return $config;
