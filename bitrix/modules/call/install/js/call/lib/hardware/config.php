<?php

if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => [
		'./dist/hardware.bundle.js',
	],
	'rel' => [
		'call.lib.media-log',
		'main.core',
		'main.core.events',
	],
	'skip_core' => false,
];