<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/annual-summary-admin.bundle.js',
    'css' => './dist/annual-summary-admin.bundle.css',
    'rel' => [
		'main.core',
		'ui.a11y',
		'ui.design-tokens',
		'ui.design-tokens.air',
		'ui.system.typography',
	],
    'skip_core' => false,
];
