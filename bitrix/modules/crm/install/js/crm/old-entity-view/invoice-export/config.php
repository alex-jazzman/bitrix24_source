<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/invoice-export.bundle.js',
    'css' => './dist/invoice-export.bundle.css',
    'rel' => [
		'main.core',
		'ui.buttons',
		'ui.design-tokens',
		'ui.design-tokens.air',
		'ui.hint',
		'ui.stepprocessing',
		'ui.system.typography',
	],
    'skip_core' => false,
];
