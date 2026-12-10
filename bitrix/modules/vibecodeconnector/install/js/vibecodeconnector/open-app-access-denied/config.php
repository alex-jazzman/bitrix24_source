<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/open-app-access-denied.bundle.js',
    'css' => './dist/open-app-access-denied.bundle.css',
    'rel' => [
		'main.polyfill.core',
	],
    'skip_core' => true,
];
