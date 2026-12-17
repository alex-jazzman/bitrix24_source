<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/record.bundle.js',
    'css' => './dist/record.bundle.css',
    'rel' => [
		'call.core',
		'call.lib.analytics',
		'main.core',
		'main.popup',
		'ui.a11y',
		'ui.system.menu',
	],
    'skip_core' => false,
];
