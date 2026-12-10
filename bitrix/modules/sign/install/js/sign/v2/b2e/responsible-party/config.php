<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/responsible-party.bundle.js',
    'css' => './dist/responsible-party.bundle.css',
    'rel' => [
		'main.core',
		'sign.type',
		'sign.v2.b2e.representative-selector',
		'ui.system.checkbox',
		'ui.system.input',
	],
    'skip_core' => false,
];
