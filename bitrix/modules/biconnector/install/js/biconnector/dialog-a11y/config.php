<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/dialog-a11y.bundle.js',
    'css' => './dist/dialog-a11y.bundle.css',
    'rel' => [
		'main.core',
		'ui.a11y',
		'ui.system.dialog',
	],
    'skip_core' => false,
];
