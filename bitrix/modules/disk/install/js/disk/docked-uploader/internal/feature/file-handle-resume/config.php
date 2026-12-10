<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/file-handle-resume.bundle.js',
	'rel' => [
		'disk.docked-uploader.internal.infrastructure.service.handle-store',
		'main.core',
	],
	'skip_core' => false,
];
