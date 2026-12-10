<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/catalog-analytics.bundle.js',
    'css' => './dist/catalog-analytics.bundle.css',
    'rel' => [
		'main.core',
		'main.polyfill.intersectionobserver',
		'ui.analytics',
	],
    'skip_core' => false,
];
