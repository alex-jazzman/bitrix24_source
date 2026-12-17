<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/format.bundle.js',
    'css' => './dist/format.bundle.css',
    'rel' => [
		'main.polyfill.core',
	],
    'skip_core' => true,
];
