<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/filter-field-mode.bundle.js',
    'css' => './dist/filter-field-mode.bundle.css',
    'rel' => [
		'main.core',
		'main.core.events',
		'main.popup',
		'ui.design-tokens.air',
	],
    'skip_core' => false,
];
