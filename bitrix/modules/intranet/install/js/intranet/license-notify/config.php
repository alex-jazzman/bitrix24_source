<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/license-notify.bundle.css',
	'js' => 'dist/license-notify.bundle.js',
	'rel' => [
		'main.core',
		'main.date',
		'main.popup',
		'ui.banner-dispatcher',
		'ui.buttons',
		'ui.design-tokens',
		'ui.icon-set.api.core',
		'ui.icon-set.main',
		'ui.notification-panel',
	],
	'skip_core' => false,
];