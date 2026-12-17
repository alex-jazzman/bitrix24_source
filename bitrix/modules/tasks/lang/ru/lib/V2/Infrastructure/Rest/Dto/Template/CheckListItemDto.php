<?php

$MESS['TASKS_V2_INFRASTRUCTURE_REST_DTO_TEMPLATE_CHECKLISTITEMDTO_ID_TITLE'] = 'ID пункта';
$MESS['TASKS_V2_INFRASTRUCTURE_REST_DTO_TEMPLATE_CHECKLISTITEMDTO_ID_DESCRIPTION'] = 'Идентификатор пункта чек-листа. В tasks.template.checklist.save указывает на существующий пункт, а пункт без идентификатора создаётся';

$MESS['TASKS_V2_INFRASTRUCTURE_REST_DTO_TEMPLATE_CHECKLISTITEMDTO_PARENTID_TITLE'] = 'ID родительского пункта';
$MESS['TASKS_V2_INFRASTRUCTURE_REST_DTO_TEMPLATE_CHECKLISTITEMDTO_PARENTID_DESCRIPTION'] = 'Идентификатор родительского пункта того же шаблона, 0 — корень чек-листа. Родителем может быть только уже существующий пункт, но не сам пункт и не вложенные в него пункты. В tasks.template.checklist.save, если у пункта с ID поле не передано, родитель не меняется';

$MESS['TASKS_V2_INFRASTRUCTURE_REST_DTO_TEMPLATE_CHECKLISTITEMDTO_SORTINDEX_TITLE'] = 'Позиция';
$MESS['TASKS_V2_INFRASTRUCTURE_REST_DTO_TEMPLATE_CHECKLISTITEMDTO_SORTINDEX_DESCRIPTION'] = 'Порядковый номер пункта среди пунктов того же родителя, счёт с нуля. Если позиция не передана, в tasks.template.checklist.save пункт встаёт по порядку в запросе, в tasks.template.checklist.item.add — последним, а в tasks.template.checklist.item.update остаётся на месте. Когда tasks.template.checklist.item.update меняет позицию или родителя, соседние пункты перенумеровываются без пропусков';

$MESS['TASKS_V2_INFRASTRUCTURE_REST_DTO_TEMPLATE_CHECKLISTITEMDTO_TITLE_TITLE'] = 'Название';
$MESS['TASKS_V2_INFRASTRUCTURE_REST_DTO_TEMPLATE_CHECKLISTITEMDTO_TITLE_DESCRIPTION'] = 'Текст пункта чек-листа. Обязателен при создании пункта';

$MESS['TASKS_V2_INFRASTRUCTURE_REST_DTO_TEMPLATE_CHECKLISTITEMDTO_ISCOMPLETE_TITLE'] = 'Отметка выполнения';
$MESS['TASKS_V2_INFRASTRUCTURE_REST_DTO_TEMPLATE_CHECKLISTITEMDTO_ISCOMPLETE_DESCRIPTION'] = 'Признак того, что пункт отмечен выполненным. Отметку также ставят и снимают методы tasks.template.checklist.item.complete и tasks.template.checklist.item.renew';

$MESS['TASKS_V2_INFRASTRUCTURE_REST_DTO_TEMPLATE_CHECKLISTITEMDTO_ISIMPORTANT_TITLE'] = 'Важный пункт';
$MESS['TASKS_V2_INFRASTRUCTURE_REST_DTO_TEMPLATE_CHECKLISTITEMDTO_ISIMPORTANT_DESCRIPTION'] = 'Признак того, что пункт отмечен важным';

$MESS['TASKS_V2_INFRASTRUCTURE_REST_DTO_TEMPLATE_CHECKLISTITEMDTO_CREATORID_TITLE'] = 'ID автора';
$MESS['TASKS_V2_INFRASTRUCTURE_REST_DTO_TEMPLATE_CHECKLISTITEMDTO_CREATORID_DESCRIPTION'] = 'Идентификатор сотрудника, который создал пункт. Только для чтения';

$MESS['TASKS_V2_INFRASTRUCTURE_REST_DTO_TEMPLATE_CHECKLISTITEMDTO_TOGGLEDBYID_TITLE'] = 'ID автора последней отметки';
$MESS['TASKS_V2_INFRASTRUCTURE_REST_DTO_TEMPLATE_CHECKLISTITEMDTO_TOGGLEDBYID_DESCRIPTION'] = 'Идентификатор сотрудника, который последним отметил пункт выполненным или снял отметку. Только для чтения';

$MESS['TASKS_V2_INFRASTRUCTURE_REST_DTO_TEMPLATE_CHECKLISTITEMDTO_TOGGLEDDATE_TITLE'] = 'Дата последней отметки';
$MESS['TASKS_V2_INFRASTRUCTURE_REST_DTO_TEMPLATE_CHECKLISTITEMDTO_TOGGLEDDATE_DESCRIPTION'] = 'Дата и время, когда пункт последний раз отметили выполненным или сняли отметку. Только для чтения';

$MESS['TASKS_V2_INFRASTRUCTURE_REST_DTO_TEMPLATE_CHECKLISTITEMDTO_ACCOMPLICES_TITLE'] = 'Соисполнители';
$MESS['TASKS_V2_INFRASTRUCTURE_REST_DTO_TEMPLATE_CHECKLISTITEMDTO_ACCOMPLICES_DESCRIPTION'] = 'Сотрудники, назначенные соисполнителями пункта';

$MESS['TASKS_V2_INFRASTRUCTURE_REST_DTO_TEMPLATE_CHECKLISTITEMDTO_AUDITORS_TITLE'] = 'Наблюдатели';
$MESS['TASKS_V2_INFRASTRUCTURE_REST_DTO_TEMPLATE_CHECKLISTITEMDTO_AUDITORS_DESCRIPTION'] = 'Сотрудники, назначенные наблюдателями пункта';

$MESS['TASKS_V2_INFRASTRUCTURE_REST_DTO_TEMPLATE_CHECKLISTITEMDTO_ATTACHMENTS_TITLE'] = 'Файлы';
$MESS['TASKS_V2_INFRASTRUCTURE_REST_DTO_TEMPLATE_CHECKLISTITEMDTO_ATTACHMENTS_DESCRIPTION'] = 'Файлы, прикреплённые к пункту: id — идентификатор вложения, objectId — идентификатор файла на Диске. Только для чтения, вложения меняют методы tasks.template.checklist.item.attachment.*';

$MESS['TASKS_V2_INFRASTRUCTURE_REST_DTO_TEMPLATE_CHECKLISTITEMDTO_COLLAPSED_TITLE'] = 'Свёрнутый пункт';
$MESS['TASKS_V2_INFRASTRUCTURE_REST_DTO_TEMPLATE_CHECKLISTITEMDTO_COLLAPSED_DESCRIPTION'] = 'Признак того, что вложенные пункты свёрнуты. Значение своё у каждого сотрудника, в ответе — того, от чьего имени сделан запрос. Только для чтения, его меняют методы tasks.template.checklist.item.collapse и tasks.template.checklist.item.expand';
