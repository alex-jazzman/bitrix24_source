<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/embed.bundle.js',
	'css' => 'dist/embed.bundle.css',
	'rel' => [
		'main.core',
	],
	'skip_core' => false,
];
