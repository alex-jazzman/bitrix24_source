<?php

$agent = \Bitrix\Main\UpdateSystem\Migration::getInstance()->agent();

$agent->add('CCloudStorage::CleanUp();', 86400, false);
$agent->add('CCloudStorage::ResizeImageCleanAgent();', 3600, false);
