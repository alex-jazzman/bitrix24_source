<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/rich-text.bundle.js',
	'namespace' => 'BX.UI.UserField',
	'rel' => [
		'main.core',
		'main.core.events',
	],
	'skip_core' => false,
];
