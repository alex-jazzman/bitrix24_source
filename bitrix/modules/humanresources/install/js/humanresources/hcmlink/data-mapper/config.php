<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/index.bundle.css',
	'js' => 'dist/index.bundle.js',
	'rel' => [
		'humanresources.hcmlink.api',
		'im.v2.lib.date-formatter',
		'main.core',
		'main.core.events',
		'main.popup',
		'ui.a11y',
		'ui.alerts',
		'ui.avatar',
		'ui.buttons',
		'ui.dialogs.messagebox',
		'ui.entity-selector',
		'ui.icon-set.actions',
		'ui.icon-set.api.core',
		'ui.icon-set.api.vue',
		'ui.sidepanel.layout',
		'ui.vue3',
	],
	'skip_core' => false,
];
