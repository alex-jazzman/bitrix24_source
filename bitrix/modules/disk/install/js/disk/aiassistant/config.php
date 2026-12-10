<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/aiassistant.bundle.js',
	'css' => './dist/aiassistant.bundle.css',
	'rel' => [
		'main.core',
		'ui.design-tokens',
		'ui.design-tokens.air',
	],
	'skip_core' => false,
];
