<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/core.bundle.js',
    'css' => './dist/core.bundle.css',
    'rel' => [
		'main.core',
		'note.client',
		'note.ui.notify',
	],
    'skip_core' => false,
];
