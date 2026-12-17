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
		'main.core.events',
		'main.popup',
		'ui.cnt',
		'ui.icon-set.api.core',
		'ui.icon-set.editor',
		'ui.icon-set.outline',
		'ui.rich-text-area',
		'ui.system.menu.vue',
		'ui.text-editor',
		'ui.uploader.core',
		'ui.vue3',
		'ui.vue3.components.button',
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
