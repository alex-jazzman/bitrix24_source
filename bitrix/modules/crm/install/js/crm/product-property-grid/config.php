<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/product-property-grid.bundle.js',
    'css' => './dist/product-property-grid.bundle.css',
    'rel' => [
		'main.core',
		'main.core.events',
		'ui.notification',
	],
    'skip_core' => false,
];
