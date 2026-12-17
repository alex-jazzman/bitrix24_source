<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/thumbnail.bundle.js',
    'css' => './dist/thumbnail.bundle.css',
    'rel' => [
		'main.core',
	],
    'skip_core' => false,
];
