<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/sticker.bundle.css',
	'js' => 'dist/sticker.bundle.js',
	'rel' => [
		'im.v2.const',
		'im.v2.lib.feature',
		'main.core',
	],
	'skip_core' => false,
];
