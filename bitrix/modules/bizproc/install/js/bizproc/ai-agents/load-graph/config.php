<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/load-graph.bundle.js',
    'css' => './dist/load-graph.bundle.css',
    'rel' => [
		'main.core',
	],
    'skip_core' => false,
];
