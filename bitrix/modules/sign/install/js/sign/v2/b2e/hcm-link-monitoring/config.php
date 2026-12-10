<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/hcm-link-monitoring.bundle.js',
    'css' => './dist/hcm-link-monitoring.bundle.css',
    'rel' => [
		'main.core',
		'main.date',
	],
    'skip_core' => false,
];
