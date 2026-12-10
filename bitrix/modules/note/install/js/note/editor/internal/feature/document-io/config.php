<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/document-io.bundle.js',
	'rel' => [
		'main.core',
		'note.client',
		'note.core',
	],
	'skip_core' => false,
];
