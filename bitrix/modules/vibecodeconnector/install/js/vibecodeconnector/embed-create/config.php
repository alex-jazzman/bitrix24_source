<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/embed-create.bundle.js',
	'rel' => [
		'main.core',
		'vibecodeconnector.embed',
	],
	'skip_core' => false,
];
