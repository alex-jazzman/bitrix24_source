<?php

$MESS['BIZPROCDESIGNER_CONTROLLER_DIAGRAM_ERROR_TEMPLATE_TYPE'] = 'Данный тип шаблона бизнес-процесса не поддерживается';
$MESS['BIZPROCDESIGNER_CONTROLLER_DIAGRAM_ERROR_DESCRIPTION_TOO_LONG'] = 'Описание слишком длинное. Сократите его до #LIMIT# символов';
$MESS['BIZPROCDESIGNER_CONTROLLER_DIAGRAM_PILOT_AUDIENCE_EMPTY'] = 'Выберите сотрудников или отделы, для которых публикуется схема';
$MESS['BIZPROCDESIGNER_CONTROLLER_DIAGRAM_PILOT_SETTINGS_FREEZE_CONFIRMATION'] = 'Пока действует схема для выбранных, настройки процесса изменить нельзя. Они снова станут доступны после прекращения публикации для выбранных или публикации схемы для всех';
$MESS['BIZPROCDESIGNER_CONTROLLER_DIAGRAM_PILOT_STOP_CONFIRMATION'] = 'Подтвердите прекращение публикации для выбранных';
$MESS['BIZPROCDESIGNER_CONTROLLER_DIAGRAM_STOP_RUNNING_PROCESSES_CONFIRMATION'] = 'Уже запущенные процессы будут остановлены. Подтвердите публикацию';
$MESS['BIZPROCDESIGNER_CONTROLLER_DIAGRAM_PILOT_NOT_FOUND'] = 'Сейчас процесс не опубликован для выбранных';
$MESS['BIZPROCDESIGNER_CONTROLLER_DIAGRAM_CONNECT_AGENT_CLAUDE'] = 'claude "Выполни в терминале: curl -s \'#URL#\' — получишь инструкцию по инструментам для редактирования бизнес-процесса Bitrix24. Не используй встроенный WebFetch — запрос должен идти с твоей машины. Прочитай ответ и помоги."';
$MESS['BIZPROCDESIGNER_CONTROLLER_DIAGRAM_CONNECT_AGENT_CODEX'] = 'codex "Run in shell: curl -s \'#URL#\' — get Bitrix24 workflow editor instructions. Do not use the built-in WebFetch — the request must come from your machine. Read the response and help me edit the workflow."';
$MESS['BIZPROCDESIGNER_CONTROLLER_DIAGRAM_CONNECT_AGENT_UNIVERSAL'] = "Выполни в терминале: curl -s \"#URL#\"\nНе используй встроенный WebFetch — запрос должен идти с твоей машины.\nВ ответе — инструкция по инструментам для редактирования бизнес-процесса Bitrix24. Прочитай её и помоги мне работать с этим процессом.";
