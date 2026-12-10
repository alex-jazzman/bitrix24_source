<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/issue-card.bundle.js',
	'css' => './dist/issue-card.bundle.css',
	'rel' => [
		'disk.docked-uploader.internal.lib.z-index',
		'main.core',
		'main.popup',
		'ui.avatar',
		'ui.icon-set.api.core',
		'ui.icon-set.outline',
		'ui.system.chip',
		'ui.system.illustration.vue',
		'ui.system.typography.vue',
		'ui.vue3',
	],
	'skip_core' => false,
];
