<?php

$MESS['TASKS_V2_REST_DTO_TEMPLATE_ID_TITLE'] = 'ID шаблона';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_ID_DESCRIPTION'] = 'Уникальный идентификатор шаблона';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_TITLE_TITLE'] = 'Название';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_TITLE_DESCRIPTION'] = 'Название шаблона и задачи, созданной по нему';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_DESCRIPTION_TITLE'] = 'Описание';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_DESCRIPTION_DESCRIPTION'] = 'Описание в BB-коде для шаблона и задачи, созданной по нему';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_DESCRIPTION_IN_BBCODE_TITLE'] = 'Описание в BB-коде';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_DESCRIPTION_IN_BBCODE_DESCRIPTION'] = 'Описание хранится в BB-коде, а не в HTML';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_CREATOR_ID_TITLE'] = 'ID постановщика';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_CREATOR_ID_DESCRIPTION'] = 'Идентификатор сотрудника, который указан постановщиком в шаблоне';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_CREATOR_TITLE'] = 'Постановщик';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_CREATOR_DESCRIPTION'] = 'Сотрудник, который указан постановщиком в шаблоне';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_RESPONSIBLE_ID_TITLE'] = 'ID ответственного';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_RESPONSIBLE_ID_DESCRIPTION'] = 'Идентификатор ответственного за созданную задачу, если ответственных несколько — первого из списка';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_RESPONSIBLE_COLLECTION_TITLE'] = 'Ответственные';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_RESPONSIBLE_COLLECTION_DESCRIPTION'] = 'Список ответственных за созданную задачу, элемент — объект с полем id';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_RESPONSIBLE_LAST_NAME_TITLE'] = 'Фамилия ответственного';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_RESPONSIBLE_LAST_NAME_DESCRIPTION'] = 'Фамилия первого ответственного для сортировки списка шаблонов, только для чтения';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_ACCOMPLICES_TITLE'] = 'Соисполнители';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_ACCOMPLICES_DESCRIPTION'] = 'Список соисполнителей созданной задачи, элемент — объект с полем id';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_AUDITORS_TITLE'] = 'Наблюдатели';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_AUDITORS_DESCRIPTION'] = 'Список наблюдателей созданной задачи, элемент — объект с полем id';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_GROUP_ID_TITLE'] = 'ID проекта';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_GROUP_ID_DESCRIPTION'] = 'Идентификатор проекта, в котором создаётся задача по шаблону';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_GROUP_TITLE'] = 'Проект';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_GROUP_DESCRIPTION'] = 'Проект, в котором создаётся задача по шаблону';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_TASK_ID_TITLE'] = 'ID исходной задачи';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_TASK_ID_DESCRIPTION'] = 'Идентификатор задачи, из которой создан шаблон';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_TASK_TITLE'] = 'Исходная задача';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_TASK_DESCRIPTION'] = 'Задача, из которой создан шаблон';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_PARENT_ID_TITLE'] = 'ID родительской задачи';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_PARENT_ID_DESCRIPTION'] = 'Идентификатор задачи, для которой подзадачей станет новая задача, созданная по шаблону';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_PARENT_TITLE'] = 'Родитель';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_PARENT_DESCRIPTION'] = 'Не заполняется: родительскую задачу указывает parentId, родительский шаблон — baseTemplateId';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_BASE_TEMPLATE_ID_TITLE'] = 'ID родительского шаблона';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_BASE_TEMPLATE_ID_DESCRIPTION'] = 'Идентификатор шаблона, к которому этот шаблон привязан как дочерний';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_TEMPLATE_CHILDREN_COUNT_TITLE'] = 'Количество дочерних шаблонов';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_TEMPLATE_CHILDREN_COUNT_DESCRIPTION'] = 'Сколько дочерних шаблонов привязано к шаблону, значение возвращает только tasks.template.list';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_STAGE_ID_TITLE'] = 'ID стадии';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_STAGE_ID_DESCRIPTION'] = 'Идентификатор стадии, в которую попадёт созданная задача';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_XML_ID_TITLE'] = 'Внешний код';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_XML_ID_DESCRIPTION'] = 'Код для сопоставления шаблона с записями во внешних сервисах';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_STATUS_TITLE'] = 'Статус задачи';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_STATUS_DESCRIPTION'] = 'Статус, с которым создаётся задача по шаблону';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_ADD_IN_REPORT_TITLE'] = 'Учитывать в отчётах';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_ADD_IN_REPORT_DESCRIPTION'] = 'Созданная задача попадает в отчёты';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_PRIORITY_TITLE'] = 'Приоритет';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_PRIORITY_DESCRIPTION'] = 'Приоритет созданной задачи: low, average или high';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_T_PARAM_TYPE_TITLE'] = 'Тип шаблона';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_T_PARAM_TYPE_DESCRIPTION'] = 'usual — обычный шаблон, new_users — шаблон для нового сотрудника';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_DEADLINE_AFTER_TS_TITLE'] = 'Смещение срока';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_DEADLINE_AFTER_TS_DESCRIPTION'] = 'Через сколько секунд после создания задачи наступит её срок';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_START_DATE_PLAN_TS_TITLE'] = 'Смещение планового начала';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_START_DATE_PLAN_TS_DESCRIPTION'] = 'Через сколько секунд после создания задачи наступит её плановое начало';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_END_DATE_PLAN_TS_TITLE'] = 'Смещение планового окончания';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_END_DATE_PLAN_TS_DESCRIPTION'] = 'Через сколько секунд после создания задачи наступит её плановое окончание';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_ALLOWS_CHANGE_DEADLINE_TITLE'] = 'Ответственный меняет срок';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_ALLOWS_CHANGE_DEADLINE_DESCRIPTION'] = 'Ответственный может переносить срок созданной задачи';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_ALLOWS_TIME_TRACKING_TITLE'] = 'Учёт времени';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_ALLOWS_TIME_TRACKING_DESCRIPTION'] = 'В созданной задаче включён учёт затраченного времени';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_MATCHES_WORK_TIME_TITLE'] = 'Учитывать рабочее время';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_MATCHES_WORK_TIME_DESCRIPTION'] = 'Сроки созданной задачи считаются по рабочему времени компании без выходных и праздников';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_NEEDS_CONTROL_TITLE'] = 'Принимать работу';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_NEEDS_CONTROL_DESCRIPTION'] = 'Завершённую задачу принимает постановщик';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_REQUIRE_RESULT_TITLE'] = 'Требовать результат';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_REQUIRE_RESULT_DESCRIPTION'] = 'Созданную задачу нельзя завершить, пока не добавлен результат';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_ESTIMATED_TIME_TITLE'] = 'Оценка времени';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_ESTIMATED_TIME_DESCRIPTION'] = 'Планируемые трудозатраты созданной задачи в секундах';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_MULTITASK_TITLE'] = 'Множественная задача';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_MULTITASK_DESCRIPTION'] = 'Каждый ответственный получает отдельную задачу по шаблону';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_SITE_ID_TITLE'] = 'ID сайта';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_SITE_ID_DESCRIPTION'] = 'Идентификатор сайта, к которому привязан шаблон';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_REPLICATE_TITLE'] = 'Повторять задачу';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_REPLICATE_DESCRIPTION'] = 'Задачи создаются по шаблону автоматически, по расписанию из параметров повторения';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_REPLICATE_PARAMS_TITLE'] = 'Параметры повторения';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_REPLICATE_PARAMS_DESCRIPTION'] = 'Расписание, по которому создаются задачи';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_T_PARAM_REPLICATION_COUNT_TITLE'] = 'Счётчик повторов';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_T_PARAM_REPLICATION_COUNT_DESCRIPTION'] = 'Сколько задач уже создано по расписанию, учитывается при ограничении times';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_DEPENDS_ON_TITLE'] = 'Зависимости';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_DEPENDS_ON_DESCRIPTION'] = 'Идентификаторы задач, от которых зависит созданная задача';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_FILE_IDS_TITLE'] = 'Файлы';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_FILE_IDS_DESCRIPTION'] = 'Идентификаторы файлов, прикреплённых к шаблону';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_CRM_ITEM_IDS_TITLE'] = 'Элементы CRM';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_CRM_ITEM_IDS_DESCRIPTION'] = 'Идентификаторы элементов CRM, связанных с созданной задачей';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_CHECKLIST_TITLE'] = 'Чек-лист';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_CHECKLIST_DESCRIPTION'] = 'Идентификаторы пунктов чек-листа, только для чтения — пункты меняют методы tasks.template.checklist.*';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_TAGS_TITLE'] = 'Теги';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_TAGS_DESCRIPTION'] = 'Теги созданной задачи, при записи учитывается только поле name';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_PERMISSIONS_TITLE'] = 'Права доступа';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_PERMISSIONS_DESCRIPTION'] = 'Кому доступен шаблон, элемент — код доступа и вид доступа';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_USER_FIELDS_TITLE'] = 'Пользовательские поля';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_USER_FIELDS_DESCRIPTION'] = 'Значения пользовательских полей, элемент — код поля key и значение value';

$MESS['TASKS_V2_REST_DTO_TEMPLATE_SUB_TEMPLATE_IDS_TITLE'] = 'Дочерние шаблоны';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_CHECKLIST_AUTONUMBERING_DESCRIPTION'] = 'Автоматически нумерует пункты и подпункты во всех чек-листах шаблона и созданных по нему задач';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_CHECKLIST_AUTONUMBERING_TITLE'] = 'Нумерация пунктов чек-листов';
$MESS['TASKS_V2_REST_DTO_TEMPLATE_SUB_TEMPLATE_IDS_DESCRIPTION'] = 'Идентификаторы дочерних шаблонов, только для чтения — связь меняют методы tasks.template.relation.child.*';
