<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/vibe-balance-format.bundle.js',
    'css' => './dist/vibe-balance-format.bundle.css',
    'rel' => [
		'main.core',
	],
    'skip_core' => false,
];
