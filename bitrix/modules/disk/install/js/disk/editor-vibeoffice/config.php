<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/editor-vibeoffice.bundle.js',
    'css' => './dist/editor-vibeoffice.bundle.css',
    'namespace' => 'BX.Disk.Editor',
    'rel' => [
		'disk.document-header',
		'main.core',
		'main.core.events',
		'main.loader',
		'pull.client',
		'ui.a11y',
		'ui.alerts',
		'ui.buttons',
		'ui.design-tokens.air',
		'ui.notification',
	],
    'skip_core' => false,
];
