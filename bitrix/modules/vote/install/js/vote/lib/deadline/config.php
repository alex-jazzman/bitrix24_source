<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/deadline.bundle.js',
    'css' => './dist/deadline.bundle.css',
    'rel' => [
		'main.polyfill.core',
	],
    'skip_core' => true,
];
