<?php

$agent = \Bitrix\Main\UpdateSystem\Migration::getInstance()->agent();

$agent
	->add('CControllerMember::UnregisterExpiredAgent();', 86400, true)
	->add('CControllerAgent::CleanUp();', 86400, false)
;
