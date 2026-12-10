<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

// Entry point of the docked uploader on every portal page outside Disk (TPL-01). Loaded by
// the disk OnEpilog handler; the facade comes along by `rel` together with its settings.
return [
	'js' => './dist/portal.bundle.js',
	'rel' => [
		'disk.docked-uploader',
		'main.core',
	],
	'skip_core' => false,
];
