<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/history-bulk-delete.bundle.js',
    'css' => './dist/history-bulk-delete.bundle.css',
    'rel' => [
		'main.core',
		'main.core.events',
		'ui.buttons',
	],
    'skip_core' => false,
];
