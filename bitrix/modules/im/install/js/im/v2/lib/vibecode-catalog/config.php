<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/vibecode-catalog.bundle.js',
    'css' => './dist/vibecode-catalog.bundle.css',
    'rel' => [
		'im.v2.lib.logger',
		'main.core',
		'main.core.events',
	],
    'skip_core' => false,
];
