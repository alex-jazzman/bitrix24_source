<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/start-catalog.bundle.js',
    'css' => './dist/start-catalog.bundle.css',
    'rel' => [
		'main.core',
		'main.core.events',
		'main.loader',
		'ui.a11y',
		'ui.buttons',
		'ui.design-tokens',
		'ui.design-tokens.air',
		'ui.icon-set.api.core',
	],
    'skip_core' => false,
];
