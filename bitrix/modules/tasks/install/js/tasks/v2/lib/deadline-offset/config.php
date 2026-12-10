<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/deadline-offset.bundle.js',
    'css' => './dist/deadline-offset.bundle.css',
    'rel' => [
		'main.core',
	],
    'skip_core' => false,
];
