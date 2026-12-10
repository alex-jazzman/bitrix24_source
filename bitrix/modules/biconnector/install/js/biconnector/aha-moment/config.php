<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/aha-moment.bundle.css',
	'js' => 'dist/aha-moment.bundle.js',
	'rel' => [
		'main.core',
		'main.popup',
		'ui.a11y',
	],
	'skip_core' => false,
];
