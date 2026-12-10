<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/customcode.bundle.js',
    'css' => './dist/customcode.bundle.css',
    'rel' => [
		'main.core',
	],
    'skip_core' => false,
];
