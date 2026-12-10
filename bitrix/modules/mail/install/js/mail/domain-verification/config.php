<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
	'js' => './dist/domain-verification.bundle.js',
	'css' => './dist/domain-verification.bundle.css',
	'rel' => [
		'main.core',
		'main.core.events',
		'main.date',
		'ui.buttons',
		'ui.design-tokens',
		'ui.design-tokens.air',
	],
	'skip_core' => false,
];
