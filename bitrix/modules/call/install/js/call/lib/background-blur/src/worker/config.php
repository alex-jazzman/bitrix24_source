<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

// served as a static file, the main thread starts it with `new Worker(url)`
return [
	'js' => [
		'./dist/pipeline-worker.bundle.js',
	],
	'rel' => [
		'main.polyfill.core',
	],
	'skip_core' => true,
];
