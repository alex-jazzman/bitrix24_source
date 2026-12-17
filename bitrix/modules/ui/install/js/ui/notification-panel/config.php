<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/notification-panel.bundle.css',
	'js' => 'dist/notification-panel.bundle.js',
	'namespace' => 'BX.UI',
	'rel' => [
		'main.core',
		'main.core.events',
		'main.popup',
		'ui.design-tokens',
		'ui.icon-set.api.core',
	],
	'skip_core' => false,
];
