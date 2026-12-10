<?php

$MESS['TASKS_V2_REPLICATION_ROLE_ALL'] = 'Все роли';
$MESS['TASKS_V2_REPLICATION_ROLE_ORIGINATOR'] = 'Поручил';
$MESS['TASKS_V2_REPLICATION_ROLE_RESPONSIBLE'] = 'Делаю';
$MESS['TASKS_V2_REPLICATION_ROLE_ACCOMPLICE'] = 'Помогаю';
$MESS['TASKS_V2_REPLICATION_ROLE_AUDITOR'] = 'Наблюдаю';

$MESS['TASKS_V2_REPLICATION_TYPE_SCHEDULE'] = 'По графику';
$MESS['TASKS_V2_REPLICATION_TYPE_DEADLINE'] = 'К крайнему сроку';
$MESS['TASKS_V2_REPLICATION_TYPE_AFTER_COMPLETION'] = 'После завершения';

$MESS['TASKS_V2_REPLICATION_STATUS_PAUSED'] = 'Повтор на паузе';
$MESS['TASKS_V2_REPLICATION_STATUS_FINISHED'] = 'Повтор завершён';
$MESS['TASKS_V2_REPLICATION_STATUS_ERROR'] = 'Сбой постановки';
$MESS['TASKS_V2_REPLICATION_ERROR_HINT_DEFAULT'] = 'Постановка не сработала. Причина — в логе шаблона';
$MESS['TASKS_V2_REPLICATION_IMPORTANT'] = 'Важная задача';

$MESS['TASKS_V2_REPLICATION_RESPONSIBLE_BY_SETTINGS'] = 'По настройке';

$MESS['TASKS_V2_REPLICATION_PERIOD_WEEK'] = 'Неделя';
$MESS['TASKS_V2_REPLICATION_PERIOD_MONTH'] = 'Месяц';
$MESS['TASKS_V2_REPLICATION_PERIOD_QUARTER'] = 'Квартал';
$MESS['TASKS_V2_REPLICATION_PERIOD_YEAR'] = 'Год';
$MESS['TASKS_V2_REPLICATION_PERIOD_TODAY'] = 'Сегодня';
$MESS['TASKS_V2_REPLICATION_PERIOD_LABEL_QUARTER'] = '#NUM#-й квартал #YEAR#';
$MESS['TASKS_V2_REPLICATION_PERIOD_LABEL_YEAR'] = '#YEAR# год';
$MESS['TASKS_V2_REPLICATION_TODAY'] = 'Сегодня';
$MESS['TASKS_V2_REPLICATION_NAV_PREVIOUS'] = 'Предыдущий период';
$MESS['TASKS_V2_REPLICATION_NAV_NEXT'] = 'Следующий период';
$MESS['TASKS_V2_REPLICATION_PERIOD_PREV'] = 'Предыдущий период';
$MESS['TASKS_V2_REPLICATION_PERIOD_NEXT'] = 'Следующий период';
$MESS['TASKS_V2_REPLICATION_EDIT_REPEAT'] = 'Настроить повтор';

$MESS['TASKS_V2_REPLICATION_BUCKET_EMPTY'] = 'Нет повтора';
$MESS['TASKS_V2_REPLICATION_BUCKET_FACT'] = 'Состоявшаяся постановка';
$MESS['TASKS_V2_REPLICATION_BUCKET_PLAN'] = 'Здесь будет повтор';
$MESS['TASKS_V2_REPLICATION_BUCKET_TODAY'] = 'Постановка сегодня';
$MESS['TASKS_V2_REPLICATION_BUCKET_ERROR'] = 'Сбой постановки';
$MESS['TASKS_V2_REPLICATION_BUCKET_NA'] = 'Расписание недоступно — тип «После завершения предыдущей»';
$MESS['TASKS_V2_REPLICATION_BUCKET_NA_SHORT'] = 'н/д';
$MESS['TASKS_V2_REPLICATION_BUCKET_NA_HINT'] = 'Расписание недоступно: постановки этого типа зависят от завершения предыдущей задачи, поэтому будущие даты не планируются';
$MESS['TASKS_V2_REPLICATION_BUCKET_SUMMARY'] = 'Всего #TOTAL#: завершено — #COMPLETED#, создано — #CREATED#, запланировано — #PLANNED#';
$MESS['TASKS_V2_REPLICATION_BUCKET_ERROR_COUNT'] = 'Сбоев — #COUNT#';
$MESS['TASKS_V2_REPLICATION_LOADING'] = 'Расписание загружается';
$MESS['TASKS_V2_REPLICATION_GRID_LOAD_ERROR'] = 'Не удалось загрузить регулярные задачи. Попробуйте ещё раз';
$MESS['TASKS_V2_REPLICATION_RETRY'] = 'Повторить';
$MESS['TASKS_V2_REPLICATION_SCHEDULE_DIALOG'] = 'Расписание регулярных задач';
$MESS['TASKS_V2_REPLICATION_AGENDA_POPUP'] = 'Постановки регулярной задачи';

$MESS['TASKS_V2_REPLICATION_LOAD_TITLE'] = 'Загруженность';
$MESS['TASKS_V2_REPLICATION_LOAD_SUMMARY'] = 'Σ #TOTAL# постановок · по всем #COUNT# шаблонам';


$MESS['TASKS_V2_REPLICATION_CREATE'] = 'Создать';

$MESS['TASKS_V2_REPLICATION_ROW_DELETE_TITLE'] = 'Удалить регулярную задачу?';
$MESS['TASKS_V2_REPLICATION_ROW_DELETE_MESSAGE'] = 'Правило повтора удалится, и новые задачи создаваться больше не будут. Уже созданные задачи останутся в списке';
$MESS['TASKS_V2_REPLICATION_GROUP_DELETE_TITLE'] = 'Удалить регулярные задачи?';
$MESS['TASKS_V2_REPLICATION_GROUP_DELETE_MESSAGE'] = 'Правило повтора удалится, и новые задачи создаваться больше не будут. Уже созданные задачи останутся в списке';
$MESS['TASKS_V2_REPLICATION_GROUP_DELETE_OK'] = 'Удалить';
$MESS['TASKS_V2_REPLICATION_ROW_RESULT_OK'] = 'Готово';
$MESS['TASKS_V2_REPLICATION_ROW_RESULT_DENIED'] = 'Недостаточно прав';
$MESS['TASKS_V2_REPLICATION_ROW_RESULT_ERROR'] = 'Не удалось выполнить действие';
$MESS['TASKS_V2_REPLICATION_GROUP_RESULT_OK'] = 'Применено к #OK# задачам';
$MESS['TASKS_V2_REPLICATION_GROUP_RESULT_PARTIAL'] = 'Применено к #OK# из #TOTAL#: часть недоступна';
$MESS['TASKS_V2_REPLICATION_BATCH_REQUEST_ERROR'] = 'Не удалось выполнить действие. Попробуйте ещё раз';

$MESS['TASKS_V2_REPLICATION_GRAPH_SWITCH'] = 'График повторов';

$MESS['TASKS_REPLICATION_SETTINGS_GROUP_NONE'] = 'Без группировки';
$MESS['TASKS_REPLICATION_SETTINGS_GROUP_PROJECT'] = 'По проекту';
$MESS['TASKS_REPLICATION_SETTINGS_SORT_TITLE'] = 'Сортировка';
$MESS['TASKS_REPLICATION_SETTINGS_SORT_MY'] = 'Моя сортировка';
$MESS['TASKS_REPLICATION_SETTINGS_SORT_ACTIVITY'] = 'По активности';
$MESS['TASKS_REPLICATION_SETTINGS_SORT_NAME'] = 'Название';
$MESS['TASKS_REPLICATION_SETTINGS_SORT_DEADLINE'] = 'Крайний срок';
$MESS['TASKS_REPLICATION_SETTINGS_SORT_REGULARITY'] = 'Условие повтора';
$MESS['TASKS_REPLICATION_SETTINGS_SORT_ORIGINATOR'] = 'Постановщик';
$MESS['TASKS_REPLICATION_SETTINGS_SORT_ASSIGNEE'] = 'Исполнитель';
$MESS['TASKS_REPLICATION_SETTINGS_SORT_PRIORITY'] = 'Важность';
$MESS['TASKS_REPLICATION_SETTINGS_SORT_CREATED'] = 'Дата создания';
$MESS['TASKS_REPLICATION_SETTINGS_SORT_CHANGED'] = 'Дата изменения';
$MESS['TASKS_REPLICATION_SETTINGS_SORT_DIR_ASC'] = 'По возрастанию';
$MESS['TASKS_REPLICATION_SETTINGS_SORT_DIR_DESC'] = 'По убыванию';
$MESS['TASKS_REPLICATION_SETTINGS_SYNC'] = 'Синхронизация с внешним календарём';
$MESS['TASKS_REPLICATION_SETTINGS_EXPORT'] = 'Экспорт в Excel';
$MESS['TASKS_REPLICATION_SETTINGS_IMPORT'] = 'Импорт задач';
$MESS['TASKS_REPLICATION_SETTINGS_SAVE_ERROR'] = 'Не удалось сохранить настройки. Попробуйте ещё раз';
