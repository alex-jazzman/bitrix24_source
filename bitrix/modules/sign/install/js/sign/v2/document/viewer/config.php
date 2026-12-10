<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/viewer.bundle.js',
    'css' => './dist/viewer.bundle.css',
    'rel' => [
		'main.core',
	],
    'skip_core' => false,
];
