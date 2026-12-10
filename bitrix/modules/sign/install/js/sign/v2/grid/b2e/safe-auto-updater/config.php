<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/safe-auto-updater.bundle.js',
    'css' => './dist/safe-auto-updater.bundle.css',
    'rel' => [
		'main.core',
		'main.core.events',
		'ui.a11y',
		'ui.design-tokens.air',
		'ui.notification',
	],
    'skip_core' => false,
];
