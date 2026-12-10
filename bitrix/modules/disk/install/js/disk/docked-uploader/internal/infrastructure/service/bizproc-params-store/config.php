<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/bizproc-params-store.bundle.js',
	'rel' => [
		'main.core',
	],
	'skip_core' => false,
];
