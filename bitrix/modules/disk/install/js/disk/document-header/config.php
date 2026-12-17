<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/document-header.bundle.js',
    'css' => './dist/document-header.bundle.css',
    'namespace' => 'BX.Disk',
    'rel' => [
		'main.core',
		'main.core.events',
		'ui.a11y',
		'ui.analytics',
		'ui.buttons',
		'ui.icon-set.api.core',
		'ui.icon-set.main',
		'ui.notification',
		'ui.notification-panel',
		'ui.system.typography',
	],
    'skip_core' => false,
];
