<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/catalog-analytics.bundle.js',
    'css' => './dist/catalog-analytics.bundle.css',
    'namespace' => 'BX.Vibecodeconnector',
    'rel' => [
		'main.core',
		'ui.analytics',
	],
    'skip_core' => false,
];
