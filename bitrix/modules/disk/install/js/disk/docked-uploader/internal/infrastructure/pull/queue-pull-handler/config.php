<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/queue-pull-handler.bundle.js',
	'rel' => [
		'disk.docked-uploader.internal.feature.apply-from-pull',
		'main.core',
	],
	'skip_core' => false,
];
