<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/label.bundle.css',
	'js' => 'dist/label.bundle.js',
	'namespace' => 'BX.UI.System.Label',
	'rel' => [
		'main.core',
	],
	'skip_core' => false,
];
