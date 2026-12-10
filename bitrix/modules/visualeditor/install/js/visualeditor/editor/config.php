<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => [
		'./vendor/ve.js',
		'./dist/editor.bundle.js',
	],
	'rel' => [
		'main.core',
	],
	'skip_core' => false,
];
