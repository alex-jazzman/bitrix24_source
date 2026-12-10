<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/processing-decision.bundle.js',
    'css' => './dist/processing-decision.bundle.css',
    'rel' => [
		'main.core',
		'main.date',
		'sign.v2.api',
		'ui.buttons',
		'ui.system.dialog',
		'ui.system.input',
		'ui.system.typography',
	],
    'skip_core' => false,
];
