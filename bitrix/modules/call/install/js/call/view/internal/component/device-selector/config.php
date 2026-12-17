<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/device-selector.bundle.js',
    'css' => './dist/device-selector.bundle.css',
    'rel' => [
		'call.core',
		'call.lib.background-dialog',
		'main.core',
		'main.popup',
		'ui.a11y',
		'ui.switcher',
	],
    'skip_core' => false,
];
