<?php

$MESS['TASKS_V2_INFRASTRUCTURE_REST_CONTROLLER_TEMPLATE_CHECKLIST_GETACTION_TITLE'] = 'Получение чек-листа шаблона';
$MESS['TASKS_V2_INFRASTRUCTURE_REST_CONTROLLER_TEMPLATE_CHECKLIST_GETACTION_DESCRIPTION'] = 'Все пункты чек-листа шаблона приходят одной плоской коллекцией: вложенность задаёт parentId, порядок внутри родителя — sortIndex. Чек-лист читается целиком, без постраничной навигации. У шаблона без чек-листа коллекция пуста. Приложению нужен скоуп по имени модуля — tasks';

$MESS['TASKS_V2_INFRASTRUCTURE_REST_CONTROLLER_TEMPLATE_CHECKLIST_SAVEACTION_TITLE'] = 'Сохранение чек-листа шаблона целиком';
$MESS['TASKS_V2_INFRASTRUCTURE_REST_CONTROLLER_TEMPLATE_CHECKLIST_SAVEACTION_DESCRIPTION'] = 'Чек-лист шаблона заменяется переданным набором пунктов: пункт с ID сохраняется, пункт без ID создаётся, непереданные пункты удаляются, пустой items очищает чек-лист. У пункта с ID поля, которых нет в запросе, сохраняют текущие значения. parentId ссылается только на уже существующий пункт, поэтому новый пункт и вложенный в него одним вызовом не создать; 0 означает корень. Ссылаться на сам пункт или вложенный в него пункт нельзя. Правка проходит через общий конвейер изменения шаблона и может расширить состав его участников. В ответе только признак успеха, состояние читается вызовом tasks.template.checklist.get. Приложению нужен скоуп по имени модуля — tasks';

$MESS['TASKS_V2_INFRASTRUCTURE_REST_CONTROLLER_TEMPLATE_CHECKLIST_COMPLETEACTION_TITLE'] = 'Выполнение всех пунктов чек-листа';
$MESS['TASKS_V2_INFRASTRUCTURE_REST_CONTROLLER_TEMPLATE_CHECKLIST_COMPLETEACTION_DESCRIPTION'] = 'Все пункты чек-листа шаблона отмечаются выполненными. У шаблона без чек-листа вызов тоже завершается успешно. В ответе только признак успеха, состояние читается вызовом tasks.template.checklist.get. Приложению нужен скоуп по имени модуля — tasks';

$MESS['TASKS_V2_INFRASTRUCTURE_REST_CONTROLLER_TEMPLATE_CHECKLIST_RENEWACTION_TITLE'] = 'Отмена выполнения всех пунктов чек-листа';
$MESS['TASKS_V2_INFRASTRUCTURE_REST_CONTROLLER_TEMPLATE_CHECKLIST_RENEWACTION_DESCRIPTION'] = 'Со всех пунктов чек-листа шаблона снимаются отметки о выполнении. У шаблона без чек-листа вызов тоже завершается успешно. В ответе только признак успеха, состояние читается вызовом tasks.template.checklist.get. Приложению нужен скоуп по имени модуля — tasks';
