<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/pdf-viewer.bundle.css',
	'js' => 'dist/pdf-viewer.bundle.js',
	'rel' => [
		'main.polyfill.core',
		'ui.pdfjs-viewer',
	],
	'skip_core' => true,
];
