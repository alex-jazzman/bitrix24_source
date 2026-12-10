<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/image-load-queue.bundle.js',
    'css' => './dist/image-load-queue.bundle.css',
    'rel' => [
		'main.polyfill.core',
	],
    'skip_core' => true,
];
