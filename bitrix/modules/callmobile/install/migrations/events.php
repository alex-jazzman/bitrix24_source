<?php

$event = \Bitrix\Main\UpdateSystem\Migration::getInstance()->event();

$event
	->register(
		'mobileapp',
		'onJNComponentWorkspaceGet',
		\Bitrix\CallMobile\Workspace::class,
		'getPath',
	)
;
