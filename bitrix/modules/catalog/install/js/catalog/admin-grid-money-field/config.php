<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/admin-grid-money-field.bundle.js',
    'rel' => [
		'catalog.money-rounding',
		'currency.currency-core',
		'main.core',
		'main.core.events',
	],
    'skip_core' => false,
];
