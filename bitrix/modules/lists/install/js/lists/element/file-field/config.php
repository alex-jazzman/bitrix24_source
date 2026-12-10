<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/file-field.bundle.js',
    'css' => './dist/file-field.bundle.css',
    'rel' => [
		'bizproc.task.file-field',
		'main.core',
	],
    'skip_core' => false,
];
