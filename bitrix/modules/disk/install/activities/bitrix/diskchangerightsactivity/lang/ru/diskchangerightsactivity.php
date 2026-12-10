<?php

$MESS['BPDCHR_MAP_OBJECT_ID'] = 'Файл или папка';
$MESS['BPDCHR_MAP_OBJECT_ID_HINT'] = 'Право действует на самом файле или папке Диска: у файла из поля элемента CRM оно не открывает доступ к карточке элемента';
$MESS['BPDCHR_MAP_OBJECT_SOURCE'] = 'Источник значения';
$MESS['BPDCHR_MAP_OBJECT_SOURCE_HINT'] = 'Одно и то же число означает разные файлы: в поле с файлом это идентификатор вложения, а не файла Диска';
$MESS['BPDCHR_MAP_MODE'] = 'Действие';
$MESS['BPDCHR_MAP_TASK_NAME'] = 'Уровень доступа';
$MESS['BPDCHR_MAP_RECIPIENTS'] = 'Получатели';
$MESS['BPDCHR_MAP_OPERATOR'] = 'Выполнить от имени';

$MESS['BPDCHR_OBJECT_SOURCE_OBJECT'] = 'Идентификатор файла или папки Диска';
$MESS['BPDCHR_OBJECT_SOURCE_FILE_FIELD'] = 'Значение поля с файлом';

$MESS['BPDCHR_MODE_GRANT'] = 'Выдать право';
$MESS['BPDCHR_MODE_REVOKE'] = 'Отозвать право';

$MESS['BPDCHR_TASK_DISK_ACCESS_READ'] = 'Чтение';
$MESS['BPDCHR_TASK_DISK_ACCESS_ADD'] = 'Добавление';
$MESS['BPDCHR_TASK_DISK_ACCESS_EDIT'] = 'Редактирование';
$MESS['BPDCHR_TASK_DISK_ACCESS_FULL'] = 'Полный доступ';

$MESS['BPDCHR_ERROR_ACCESS_DENIED'] = 'Настраивать это действие может только администратор Битрикс24';

$MESS['BPDCHR_LOG_OBJECT_NOT_FOUND'] = 'Файл или папка не найдены. Права не изменены';
$MESS['BPDCHR_LOG_OBJECT_IN_TRASH'] = 'Файл или папка находятся в корзине. Права не изменены';
$MESS['BPDCHR_LOG_NO_INTERNAL_RIGHTS'] = 'В этом хранилище нельзя настраивать права на отдельные файлы и папки. Права не изменены';
$MESS['BPDCHR_LOG_ACCESS_DENIED'] = 'У пользователя из поля «Выполнить от имени» нет прав менять доступ к этому файлу или папке. Права не изменены';
$MESS['BPDCHR_LOG_UNKNOWN_TASK'] = 'Выбранный уровень доступа не найден. Права не изменены';
$MESS['BPDCHR_LOG_COULD_NOT_CHANGE'] = 'Не удалось изменить права доступа';
$MESS['BPDCHR_LOG_EMPTY_OPERATOR'] = 'Не указан пользователь в поле «Выполнить от имени». Права не изменены';
$MESS['BPDCHR_LOG_EMPTY_RECIPIENTS'] = 'В поле «Кому» нет ни одного получателя. Права не изменены';
$MESS['BPDCHR_LOG_UNKNOWN_MODE'] = 'Не удалось определить действие: выдать или отозвать право. Права не изменены';
$MESS['BPDCHR_LOG_UNKNOWN_OBJECT_SOURCE'] = 'Не удалось определить значение поля «Что указано выше». Права не изменены';
$MESS['BPDCHR_LOG_MULTIPLE_OBJECTS'] = 'В поле «Файл или папка» пришло несколько значений, а изменить доступ можно только для одного файла или папки. Права не изменены';
$MESS['BPDCHR_LOG_OBJECT_RESOLVED'] = 'Права изменяются для «#NAME#» (идентификатор #ID#)';

$MESS['BPDCHR_LOG_GRANTED'] = 'Право «#LEVEL#» выдано: #CODE#';
$MESS['BPDCHR_LOG_REVOKED'] = 'Право «#LEVEL#» отозвано: #CODE#';
$MESS['BPDCHR_LOG_SKIPPED_RECIPIENT'] = 'Получатель пропущен: #CODE#';
$MESS['BPDCHR_LOG_SKIPPED_EMPTY_NODE'] = 'Получатель пропущен: в подразделении #CODE# нет сотрудников';
$MESS['BPDCHR_LOG_SKIPPED_INHERITED'] = 'Право получателю #CODE# не отозвано: на самом файле или папке такого права нет. Если получатель по-прежнему видит файл или папку, право выдано выше по дереву папок — снимите его там';
$MESS['BPDCHR_LOG_SKIPPED_PROHIBITED'] = 'Право получателю #CODE# не выдано: для него стоит запрет на этом файле или папке либо выше по дереву папок. Снимите запрет в окне «Доступ»';
$MESS['BPDCHR_LOG_SKIPPED_OTHER_DOMAIN'] = 'У получателя #CODE# осталось право от общего доступа. Отозвать его можно только в окне «Доступ»';
$MESS['BPDCHR_LOG_REVOKED_OTHER_DOMAIN_LEFT'] = 'Право «#LEVEL#» отозвано: #CODE#. У получателя осталось право от общего доступа — отозвать его можно только в окне «Доступ»';
$MESS['BPDCHR_LOG_SKIPPED_NOT_APPLIED'] = 'Право получателю #CODE# не выдано: после записи его нет на файле или папке';
$MESS['BPDCHR_LOG_WIDENED_RECIPIENT'] = 'Получатель #VALUE# записан кодом #CODE#: право изменится у всех сотрудников подразделения, включая вложенные подразделения';
$MESS['BPDCHR_LOG_SKIPPED_TOO_MANY_USERS'] = 'Получатель #CODE# пропущен: в нём слишком много сотрудников, чтобы выдать право каждому отдельно';
$MESS['BPDCHR_LOG_SKIPPED_TOO_MANY_CODES'] = 'Получатель #CODE# пропущен: вместе с остальными получателями их слишком много для одной выдачи. Разбейте выдачу на несколько активити';
$MESS['BPDCHR_LOG_OPERATOR_AMONG_RECIPIENTS'] = 'Под код #CODE# подпадает и пользователь из поля «Выполнить от имени» — право отозвано и у него';
