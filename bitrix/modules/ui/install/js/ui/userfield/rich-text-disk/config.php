<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/rich-text-disk.bundle.js',
	'css' => './dist/rich-text-disk.bundle.css',
	'namespace' => 'BX.UI.UserField',
	'rel' => [
		'main.core',
		'main.core.events',
		'ui.icon-set.api.core',
		'ui.icon-set.outline',
		'ui.lexical.clipboard',
		'ui.lexical.core',
		'ui.lexical.html',
		'ui.lexical.link',
		'ui.notification',
		'ui.system.menu',
		'ui.text-editor',
		'ui.uploader.core',
		'ui.uploader.tile-widget',
		'ui.uploader.vue',
		'ui.vue3',
	],
	'skip_core' => false,
];
