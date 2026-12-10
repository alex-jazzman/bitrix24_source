<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/money-rounding.bundle.js',
	'rel' => [
		'main.core',
		'main.polyfill.core',
	],
	'skip_core' => true,
];
