<?php

$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_GET_TITLE'] = 'Получение шаблона';
$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_GET_DESCRIPTION'] = 'Шаблон возвращается по идентификатору, состав полей ответа задаётся параметром select. Поля, которые метод не заполняет, в ответ не попадают и в select не принимаются';

$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_LIST_TITLE'] = 'Список шаблонов';
$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_LIST_DESCRIPTION'] = 'Возвращаются шаблоны, доступные сотруднику, от имени которого сделан запрос. Отбор, сортировка и постраничная навигация задаются параметрами filter, order и pagination, а общее количество шаблонов в ответе не передаётся';

$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_ADD_TITLE'] = 'Создание шаблона';
$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_ADD_DESCRIPTION'] = 'Созданный шаблон возвращается в ответе в сохранённом виде. Права доступа к шаблону задаются полем permissions, оно доступно не на всех тарифах';

$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_UPDATE_TITLE'] = 'Изменение шаблона';
$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_UPDATE_DESCRIPTION'] = 'Изменяются только переданные поля шаблона, поле permissions доступно не на всех тарифах. В ответе возвращается признак успеха, актуальные данные шаблона можно получить методом tasks.template.get';

$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_DELETE_TITLE'] = 'Удаление шаблона';
$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_DELETE_DESCRIPTION'] = 'Если в Битрикс24 доступна корзина, шаблон переносится в неё. Иначе шаблон удаляется без возможности восстановления';

$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_COPY_TITLE'] = 'Копирование шаблона';
$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_COPY_DESCRIPTION'] = 'Копия шаблона возвращается в ответе в сохранённом виде, исходный шаблон не меняется. Для копирования нужны права на чтение исходного шаблона и на создание шаблонов';
