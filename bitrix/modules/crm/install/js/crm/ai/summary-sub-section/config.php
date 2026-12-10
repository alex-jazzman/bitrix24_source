<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/summary-sub-section.bundle.js',
	'rel' => [
		'main.polyfill.core',
	],
	'skip_core' => true,
];
