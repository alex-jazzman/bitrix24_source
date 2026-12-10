<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/spotlight.bundle.js',
	'css' => './dist/spotlight.bundle.css',
	'rel' => [
		'main.core',
		'main.core.events',
		'ui.dialogs.messagebox',
	],
	'skip_core' => false,
];
