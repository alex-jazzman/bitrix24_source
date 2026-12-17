<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/vat-grid.bundle.js',
    'css' => './dist/vat-grid.bundle.css',
    'rel' => [
		'main.core',
		'ui.a11y',
		'ui.buttons',
		'ui.notification',
		'ui.stepprocessing',
		'ui.system.dialog',
	],
    'skip_core' => false,
];
