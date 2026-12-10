<?php

$MESS['BIZPROC_APPROVAL_RULES_TITLE'] = 'Автоматическое согласование';
$MESS['BIZPROC_APPROVAL_RULES_DESCRIPTION'] = 'Правила проверяются сверху вниз: первое сработавшее правило определяет, что произойдёт с заданием — его согласуют, отклонят или оставят за вами. Если задание согласовано или отклонено автоматически, вернуть его на этап согласования и изменить решение уже не получится. Если ни одно правило не сработает, задание останется за вами';
$MESS['BIZPROC_APPROVAL_RULES_DEFAULT_NAME'] = 'Мои правила согласования';
$MESS['BIZPROC_APPROVAL_RULES_DOCUMENT_TYPE'] = 'Тип документа';
$MESS['BIZPROC_APPROVAL_RULES_DOCUMENT_TYPE_PLACEHOLDER'] = 'Не заполнено';
$MESS['BIZPROC_APPROVAL_RULES_DOCUMENT_TYPE_HINT'] = 'Выбранный тип определяет, какие поля доступны в условиях и при сборке правил из описания';
$MESS['BIZPROC_APPROVAL_RULES_LOAD_FAILED'] = 'Не удалось загрузить набор';
$MESS['BIZPROC_APPROVAL_RULES_RETRY'] = 'Повторить';
$MESS['BIZPROC_APPROVAL_RULES_SAVE'] = 'Сохранить';
$MESS['BIZPROC_APPROVAL_RULES_CANCEL'] = 'Отмена';

$MESS['BIZPROC_APPROVAL_RULES_SWITCH_AUTOMATION'] = 'Разбирать задания по правилам';
$MESS['BIZPROC_APPROVAL_RULES_SWITCH_AUTOMATION_HINT'] = 'Когда настройка включена, задания обрабатываются по правилам: автоматически согласовываются, отклоняются или остаются за вами. После автоматического согласования или отклонения вернуть задание на этап согласования и изменить решение уже не получится. Когда настройка выключена, личные правила и правила руководителя не действуют, но остаются сохранёнными';
$MESS['BIZPROC_APPROVAL_RULES_SWITCH_NOTIFY'] = 'Уведомлять об автоматическом согласовании и отклонении';
$MESS['BIZPROC_APPROVAL_RULES_SWITCH_NOTIFY_HINT'] = 'Когда настройка включена, уведомления приходят после каждого автоматического согласования или отклонения — в том числе по правилам руководителя. Когда выключена, задания по-прежнему обрабатываются по правилам, но без уведомлений';

$MESS['BIZPROC_APPROVAL_RULES_OUTCOME_APPROVE'] = 'Согласовать';
$MESS['BIZPROC_APPROVAL_RULES_OUTCOME_REJECT'] = 'Отклонить';
$MESS['BIZPROC_APPROVAL_RULES_OUTCOME_MANUAL'] = 'Решить вручную';
$MESS['BIZPROC_APPROVAL_RULES_OUTCOME_MANUAL_HINT'] = 'Проверка закончится: задание останется за вами, остальные личные правила и правила из набора руководителя проверяться не будут';

$MESS['BIZPROC_APPROVAL_RULES_RULE_GROUPS_PLURAL_0'] = '#COUNT# группа условий';
$MESS['BIZPROC_APPROVAL_RULES_RULE_GROUPS_PLURAL_1'] = '#COUNT# группы условий';
$MESS['BIZPROC_APPROVAL_RULES_RULE_GROUPS_PLURAL_2'] = '#COUNT# групп условий';
$MESS['BIZPROC_APPROVAL_RULES_RULE_ADD'] = 'Добавить правило';
$MESS['BIZPROC_APPROVAL_RULES_RULE_DRAG'] = 'Изменить порядок проверки правил';
$MESS['BIZPROC_APPROVAL_RULES_RULE_MOVE_UP'] = 'Переместить правило выше';
$MESS['BIZPROC_APPROVAL_RULES_RULE_MOVE_DOWN'] = 'Переместить правило ниже';
$MESS['BIZPROC_APPROVAL_RULES_RULE_DELETE'] = 'Удалить правило';
$MESS['BIZPROC_APPROVAL_RULES_LIST_EMPTY'] = 'Правил пока нет. Добавьте первое, чтобы задания бизнес-процессов обрабатывались автоматически';
$MESS['BIZPROC_APPROVAL_RULES_ADD_LIMIT_HINT'] = 'Правил может быть не больше #LIMIT#';

$MESS['BIZPROC_APPROVAL_RULES_ERROR_COMMON'] = 'Не удалось сохранить набор. Попробуйте ещё раз';
$MESS['BIZPROC_APPROVAL_RULES_ERROR_RULES_INVALID'] = 'Набор не сохранён. Исправьте правила, отмеченные ошибкой';
$MESS['BIZPROC_APPROVAL_RULES_ERROR_NAME_EMPTY'] = 'Набор не сохранён: у него нет названия';
$MESS['BIZPROC_APPROVAL_RULES_ERROR_NAME_TOO_LONG'] = 'Набор не сохранён: название длиннее #LIMIT# символов';
$MESS['BIZPROC_APPROVAL_RULES_ERROR_RULES_LIMIT'] = 'В наборе может быть не больше #LIMIT# правил';
$MESS['BIZPROC_APPROVAL_RULES_ERROR_RULE_EMPTY'] = 'Добавьте группу условий';
$MESS['BIZPROC_APPROVAL_RULES_ERROR_GROUP_EMPTY'] = 'Добавьте условие или удалите пустую группу';
$MESS['BIZPROC_APPROVAL_RULES_ERROR_GROUPS_LIMIT'] = 'В правиле может быть не больше #LIMIT# групп условий';
$MESS['BIZPROC_APPROVAL_RULES_ERROR_CONDITIONS_LIMIT'] = 'В группе может быть не больше #LIMIT# условий';
$MESS['BIZPROC_APPROVAL_RULES_ERROR_SET_TOO_LARGE'] = 'Набор не сохранён. Удалите часть правил или условий и попробуйте ещё раз';
$MESS['BIZPROC_APPROVAL_RULES_ERROR_OUTCOME_UNKNOWN'] = 'Выберите, что сделать с заданием: согласовать, отклонить или решить вручную';
$MESS['BIZPROC_APPROVAL_RULES_ERROR_LOGIC_UNKNOWN'] = 'Выберите «и» или «или»';
$MESS['BIZPROC_APPROVAL_RULES_ERROR_FIELD_EMPTY'] = 'Укажите поле документа';
$MESS['BIZPROC_APPROVAL_RULES_ERROR_OPERATOR_UNKNOWN'] = 'Выберите способ сравнения для этого поля';
$MESS['BIZPROC_APPROVAL_RULES_ERROR_VALUE_EMPTY'] = 'Введите значение';
$MESS['BIZPROC_APPROVAL_RULES_ERROR_TEXT_TOO_LONG'] = 'Сократите текст до #LIMIT# символов';
$MESS['BIZPROC_APPROVAL_RULES_ERROR_AI_QUESTION_EMPTY'] = 'Напишите вопрос для модели';
$MESS['BIZPROC_APPROVAL_RULES_ERROR_AI_FIELDS_EMPTY'] = 'Выберите хотя бы одно поле для модели';

$MESS['BIZPROC_APPROVAL_RULES_ASSIGN_TITLE'] = 'Набор для подчинённых';
$MESS['BIZPROC_APPROVAL_RULES_ASSIGN_HINT'] = 'Набор можно выдать только прямым подчинённым. Сначала проверяются личные правила сотрудника, затем — правила руководителя';
$MESS['BIZPROC_APPROVAL_RULES_ASSIGN_ADD'] = 'Выбрать';
$MESS['BIZPROC_APPROVAL_RULES_ASSIGN_ADD_MORE'] = 'Добавить';
$MESS['BIZPROC_APPROVAL_RULES_ASSIGN_SAVE_FIRST'] = 'Сначала сохраните набор — после этого его можно будет выдать';
$MESS['BIZPROC_APPROVAL_RULES_ASSIGN_UNKNOWN_USER'] = 'Имя недоступно';
$MESS['BIZPROC_APPROVAL_RULES_ASSIGN_VOID_TITLE'] = 'Эти сотрудники больше не подчиняются вам напрямую, поэтому набор для них не действует';
$MESS['BIZPROC_APPROVAL_RULES_ASSIGN_VOID_LABEL'] = 'Не действует';

$MESS['BIZPROC_APPROVAL_RULES_ASSIGNED_TITLE'] = 'Набор руководителя';
$MESS['BIZPROC_APPROVAL_RULES_ASSIGNED_BY'] = 'Набор руководителя: #NAME#';
$MESS['BIZPROC_APPROVAL_RULES_ASSIGNED_ORDER_HINT'] = 'Наборы руководителей нельзя изменить. Правила из них проверяются после личных правил';
$MESS['BIZPROC_APPROVAL_RULES_ASSIGNED_OFF'] = 'Выключен руководителем';

$MESS['BIZPROC_APPROVAL_RULES_RULE_TITLE'] = 'Правило';
$MESS['BIZPROC_APPROVAL_RULES_RULE_BACK'] = 'Назад';
$MESS['BIZPROC_APPROVAL_RULES_RULE_OUTCOME'] = 'Решение по заданию';
$MESS['BIZPROC_APPROVAL_RULES_RULE_LOGIC'] = 'Группы условий соединяются';
$MESS['BIZPROC_APPROVAL_RULES_RULE_BINDING'] = 'Только для этого типа документа';
$MESS['BIZPROC_APPROVAL_RULES_RULE_BINDING_HINT'] = 'Когда настройка включена, правило сравнивает поля выбранного типа документа. Когда выключена, правило действует для всех типов, а поле указывается кодом';
$MESS['BIZPROC_APPROVAL_RULES_OUTCOME_REJECT_CONFIRM'] = 'Отклонять задания автоматически? После того как правило сработает, вернуть задание на этап согласования и изменить решение уже не получится';
$MESS['BIZPROC_APPROVAL_RULES_OUTCOME_REJECT_CONFIRM_YES'] = 'Да, отклонять';

$MESS['BIZPROC_APPROVAL_RULES_LOGIC_AND'] = 'и';
$MESS['BIZPROC_APPROVAL_RULES_LOGIC_OR'] = 'или';

$MESS['BIZPROC_APPROVAL_RULES_GROUP_LOGIC'] = 'Условия соединяются';
$MESS['BIZPROC_APPROVAL_RULES_GROUP_ADD'] = 'Добавить группу условий';
$MESS['BIZPROC_APPROVAL_RULES_GROUP_DELETE'] = 'Удалить группу условий';
$MESS['BIZPROC_APPROVAL_RULES_GROUP_DRAG'] = 'Изменить порядок групп';
$MESS['BIZPROC_APPROVAL_RULES_GROUP_MOVE_UP'] = 'Переместить группу выше';
$MESS['BIZPROC_APPROVAL_RULES_GROUP_MOVE_DOWN'] = 'Переместить группу ниже';
$MESS['BIZPROC_APPROVAL_RULES_GROUP_EMPTY'] = 'В группе пока нет условий';
$MESS['BIZPROC_APPROVAL_RULES_GROUP_LIMIT_HINT'] = 'Групп условий может быть не больше #LIMIT#';
$MESS['BIZPROC_APPROVAL_RULES_GROUP_ORDER_HINT'] = 'Порядок групп не влияет на решение — правило проверяет их все';

$MESS['BIZPROC_APPROVAL_RULES_CONDITION_ADD'] = 'Добавить условие';
$MESS['BIZPROC_APPROVAL_RULES_CONDITION_DELETE'] = 'Удалить условие';
$MESS['BIZPROC_APPROVAL_RULES_CONDITION_MOVE_UP'] = 'Переместить условие выше';
$MESS['BIZPROC_APPROVAL_RULES_CONDITION_MOVE_DOWN'] = 'Переместить условие ниже';
$MESS['BIZPROC_APPROVAL_RULES_CONDITION_LIMIT_HINT'] = 'Условий в группе может быть не больше #LIMIT#';
$MESS['BIZPROC_APPROVAL_RULES_CONDITION_FIELD'] = 'Поле документа';
$MESS['BIZPROC_APPROVAL_RULES_CONDITION_FIELD_CODE'] = 'Код поля документа';
$MESS['BIZPROC_APPROVAL_RULES_CONDITION_OPERATOR'] = 'Сравнение';
$MESS['BIZPROC_APPROVAL_RULES_CONDITION_VALUE'] = 'Значение';

$MESS['BIZPROC_APPROVAL_RULES_SELECT_SEARCH'] = 'Поиск';
$MESS['BIZPROC_APPROVAL_RULES_SELECT_MORE'] = 'Ещё #COUNT# результатов — уточните запрос';

$MESS['BIZPROC_APPROVAL_RULES_OPERATOR_EQ'] = 'равно';
$MESS['BIZPROC_APPROVAL_RULES_OPERATOR_NE'] = 'не равно';
$MESS['BIZPROC_APPROVAL_RULES_OPERATOR_GT'] = 'больше';
$MESS['BIZPROC_APPROVAL_RULES_OPERATOR_GTE'] = 'не меньше';
$MESS['BIZPROC_APPROVAL_RULES_OPERATOR_LT'] = 'меньше';
$MESS['BIZPROC_APPROVAL_RULES_OPERATOR_LTE'] = 'не больше';
$MESS['BIZPROC_APPROVAL_RULES_OPERATOR_CONTAINS'] = 'содержит';
$MESS['BIZPROC_APPROVAL_RULES_OPERATOR_NOT_CONTAINS'] = 'не содержит';
$MESS['BIZPROC_APPROVAL_RULES_OPERATOR_REGEXP'] = 'соответствует регулярному выражению';
$MESS['BIZPROC_APPROVAL_RULES_OPERATOR_EMPTY'] = 'не заполнено';
$MESS['BIZPROC_APPROVAL_RULES_OPERATOR_NOT_EMPTY'] = 'заполнено';

$MESS['BIZPROC_APPROVAL_RULES_AI_CONDITION'] = 'Вопрос модели';
$MESS['BIZPROC_APPROVAL_RULES_AI_CONDITION_ADD'] = 'Добавить вопрос модели';
$MESS['BIZPROC_APPROVAL_RULES_AI_QUESTION'] = 'Вопрос';
$MESS['BIZPROC_APPROVAL_RULES_AI_QUESTION_PLACEHOLDER'] = 'Например: это заявка на расходные материалы для офиса?';
$MESS['BIZPROC_APPROVAL_RULES_AI_SCOPE'] = 'Данные для модели';
$MESS['BIZPROC_APPROVAL_RULES_AI_SCOPE_WHOLE'] = 'Вся заявка';
$MESS['BIZPROC_APPROVAL_RULES_AI_SCOPE_FIELDS'] = 'Только выбранные поля';
$MESS['BIZPROC_APPROVAL_RULES_AI_SCOPE_WHOLE_WARNING'] = 'Модели будут переданы значения всех полей заявки, которые видны в задании';
$MESS['BIZPROC_APPROVAL_RULES_AI_FIELDS_UNKNOWN'] = 'Список полей появится, если привязать правило к типу документа';
$MESS['BIZPROC_APPROVAL_RULES_AI_NO_VERDICT_HINT'] = 'Если модель не ответит, это правило не согласует и не отклонит задание, даже если остальные условия выполнены. Проверка продолжится со следующего правила; если следующие правила не сработают, задание останется за вами';
$MESS['BIZPROC_APPROVAL_RULES_AI_UNAVAILABLE_HINT'] = 'Вопросы модели недоступны: модель отключена или соглашение об использовании не принято. Условие сохранится как есть, изменить его не получится';

$MESS['BIZPROC_APPROVAL_RULES_ERROR_REGEXP_BROKEN'] = 'Регулярное выражение записано с ошибкой';

$MESS['BIZPROC_APPROVAL_RULES_TEXT_MODE_TITLE'] = 'Правила из описания';
$MESS['BIZPROC_APPROVAL_RULES_TEXT_MODE_HINT'] = 'Опишите, какие заявки нужно согласовывать, отклонять или оставлять за вами. Модель соберёт правила — проверьте их, исправьте неточности и сохраните';
$MESS['BIZPROC_APPROVAL_RULES_TEXT_MODE_LABEL'] = 'Описание';
$MESS['BIZPROC_APPROVAL_RULES_TEXT_MODE_PLACEHOLDER'] = 'Например: счета до 10 000 рублей от отдела закупок согласовывать, остальные оставлять за мной';
$MESS['BIZPROC_APPROVAL_RULES_TEXT_MODE_BUILD'] = 'Собрать правила';
$MESS['BIZPROC_APPROVAL_RULES_TEXT_MODE_WAITING'] = 'Правила собираются';
$MESS['BIZPROC_APPROVAL_RULES_TEXT_MODE_STOP'] = 'Отменить сборку';
$MESS['BIZPROC_APPROVAL_RULES_TEXT_MODE_TOO_LONG'] = 'Сократите описание до #LIMIT# символов';
$MESS['BIZPROC_APPROVAL_RULES_TEXT_MODE_NO_TYPE'] = 'Сначала выберите тип документа — без него описание недоступно';
$MESS['BIZPROC_APPROVAL_RULES_TEXT_MODE_REPLACE_CONFIRM'] = 'Заменить все правила? Новые правила заменят текущий черновик, но начнут действовать только после сохранения';
$MESS['BIZPROC_APPROVAL_RULES_TEXT_MODE_REPLACE_YES'] = 'Заменить';
$MESS['BIZPROC_APPROVAL_RULES_TEXT_MODE_FAILED'] = 'Не удалось собрать правила. Попробуйте ещё раз';
$MESS['BIZPROC_APPROVAL_RULES_DRAFT_UNSAVED'] = 'Правила собраны, но ещё не сохранены';

$MESS['BIZPROC_APPROVAL_RULES_SUGGEST'] = 'Подобрать правила';
$MESS['BIZPROC_APPROVAL_RULES_SUGGEST_CANCEL'] = 'Отмена';
$MESS['BIZPROC_APPROVAL_RULES_SUGGEST_WAITING'] = 'Правила подбираются';
$MESS['BIZPROC_APPROVAL_RULES_SUGGEST_BUSY_ARIA'] = 'Правила подбираются по вашим ответам в заданиях «Согласование»';
$MESS['BIZPROC_APPROVAL_RULES_SUGGEST_NOT_ENOUGH_HISTORY'] = 'Подходящих правил для этого типа документа не нашлось';
$MESS['BIZPROC_APPROVAL_RULES_SUGGEST_ALL_DUPLICATES'] = 'Все подобранные правила уже есть в списке';
$MESS['BIZPROC_APPROVAL_RULES_SUGGEST_SKIPPED_PLURAL_0'] = 'Не поместилось #COUNT# правило. Лимит правил в наборе — #LIMIT#';
$MESS['BIZPROC_APPROVAL_RULES_SUGGEST_SKIPPED_PLURAL_1'] = 'Не поместились #COUNT# правила. Лимит правил в наборе — #LIMIT#';
$MESS['BIZPROC_APPROVAL_RULES_SUGGEST_SKIPPED_PLURAL_2'] = 'Не поместилось #COUNT# правил. Лимит правил в наборе — #LIMIT#';
$MESS['BIZPROC_APPROVAL_RULES_SUGGEST_ADDED_ARIA'] = 'В конец списка добавлено правил: #COUNT#. Они ещё не сохранены';
$MESS['BIZPROC_APPROVAL_RULES_SUGGEST_FAILED'] = 'Не удалось подобрать правила. Попробуйте ещё раз';
$MESS['BIZPROC_APPROVAL_RULES_RULE_BASIS_PLURAL_0'] = 'Основано на #COUNT# ответе';
$MESS['BIZPROC_APPROVAL_RULES_RULE_BASIS_PLURAL_1'] = 'Основано на #COUNT# ответах';
$MESS['BIZPROC_APPROVAL_RULES_RULE_BASIS_PLURAL_2'] = 'Основано на #COUNT# ответах';
$MESS['BIZPROC_APPROVAL_RULES_RULE_BASIS_ARIA'] = 'Правило основано на ваших ответах в заданиях «Согласование». Ответов: #COUNT#';
