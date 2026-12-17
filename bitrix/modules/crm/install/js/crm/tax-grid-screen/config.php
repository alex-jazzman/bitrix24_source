<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/tax-grid-screen.bundle.js',
    'css' => './dist/tax-grid-screen.bundle.css',
    'rel' => [
		'main.core',
		'ui.buttons',
		'ui.design-tokens',
		'ui.design-tokens.air',
		'ui.notification',
		'ui.system.checkbox',
		'ui.system.dialog',
	],
    'skip_core' => false,
];
