<?php
return [
	'extensions' => [
		'ui-system/typography/text',
		'loc',
		'apptheme',
		'assets/common',
		// resolved through crm:mobile-core-fallback: assets/icons/disk on a newer mobile core,
		// assets/icons on an older one
		'assets/icons', // @keep
		'assets/icons/disk', // @keep
		'layout/ui/audio-player',
		'layout/ui/file/selector',
		'utils/url',
		'utils/color',
		'utils/file',
		'layout/ui/safe-image',
		'ui-system/blocks/icon',
		'crm:timeline/item/ui/body/blocks/base',
		'crm:timeline/services/file-selector-configs',
		'crm:mobile-core-fallback',
	],
];
