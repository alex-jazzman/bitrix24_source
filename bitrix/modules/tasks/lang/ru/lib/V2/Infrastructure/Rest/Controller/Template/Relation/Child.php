<?php

$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_RELATION_CHILD_LIST_TITLE'] = 'Дочерние шаблоны';
$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_RELATION_CHILD_LIST_DESCRIPTION'] = 'Возвращаются дочерние шаблоны для шаблона из templateId. Нужно право на чтение этого шаблона. Постраничная навигация задаётся параметром pagination, параметры filter и order не поддерживаются: с ними метод отвечает ошибкой';
$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_RELATION_CHILD_LIST_BY_IDS_TITLE'] = 'Шаблоны по идентификаторам';
$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_RELATION_CHILD_LIST_BY_IDS_DESCRIPTION'] = 'Возвращаются шаблоны по идентификаторам из templateIds. Нужно право на чтение каждого шаблона: если хотя бы один шаблон не найден или недоступен, метод отвечает ошибкой на весь запрос';
$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_RELATION_CHILD_IDS_TITLE'] = 'Идентификаторы дочерних шаблонов';
$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_RELATION_CHILD_IDS_DESCRIPTION'] = 'Возвращаются идентификаторы дочерних шаблонов для каждого шаблона из templateIds. Нужно право на чтение каждого шаблона: если хотя бы один шаблон не найден или недоступен, метод отвечает ошибкой на весь запрос';
$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_RELATION_CHILD_ADD_TITLE'] = 'Привязка дочерних шаблонов';
$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_RELATION_CHILD_ADD_DESCRIPTION'] = 'Шаблоны из templateIds привязываются к шаблону из templateId как дочерние. Нужны право на чтение шаблона из templateId и право на изменение каждого шаблона из templateIds. Привязка с циклом завершается ошибкой, а с noOverride: true — и привязка шаблона, у которого уже есть родительский шаблон';
$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_RELATION_CHILD_DELETE_TITLE'] = 'Отвязка дочерних шаблонов';
$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_RELATION_CHILD_DELETE_DESCRIPTION'] = 'Шаблоны из templateIds отвязываются от родительских шаблонов, сами шаблоны не удаляются. Нужно право на изменение каждого шаблона из templateIds';
