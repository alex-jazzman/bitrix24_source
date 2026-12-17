<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/notification-manager.bundle.css',
	'js' => 'dist/notification-manager.bundle.js',
	'namespace' => 'BX.UI.NotificationManager',
	'rel' => [
		'main.core',
		'main.core.events',
		'pull.client',
		'ui.buttons',
		'ui.design-tokens',
		'ui.fonts.opensans',
		'ui.notification',
	],
	'skip_core' => false,
];
