<?php

$agent = \Bitrix\Main\UpdateSystem\Migration::getInstance()->agent();

$agent->add('\Bitrix\Transformer\Entity\CommandTable::deleteOldAgent();', 86400, false);
$agent->add('\Bitrix\Transformer\Agent\ExpiredCommandAgent::run();', 120, false);
