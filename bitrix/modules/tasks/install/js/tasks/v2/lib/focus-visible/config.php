<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/focus-visible.bundle.js',
	'rel' => [
		'main.core',
		'ui.a11y',
	],
	'skip_core' => false,
];
