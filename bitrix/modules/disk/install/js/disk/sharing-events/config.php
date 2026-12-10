<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/sharing-events.bundle.js',
    'css' => './dist/sharing-events.bundle.css',
    'rel' => [
		'main.core',
		'main.core.events',
	],
    'skip_core' => false,
];
