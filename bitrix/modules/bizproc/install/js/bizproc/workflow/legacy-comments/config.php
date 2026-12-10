<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/legacy-comments.bundle.js',
	'rel' => [
		'main.core',
		'main.core.events',
		'sidepanel',
	],
	'skip_core' => false,
];
