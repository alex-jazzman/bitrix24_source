<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/progressbar.bundle.css',
	'js' => 'dist/progressbar.bundle.js',
	'namespace' => 'BX.UI',
	'rel' => [
		'main.core',
	],
	'skip_core' => false,
];
