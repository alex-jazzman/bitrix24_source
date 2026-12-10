<?php

$MESS['BICONNECTOR_AGENT_GUIDE_REF_MCP_CHARTS_1'] = '## Справка MCP: набор `bi_charts`

Инструменты графиков. График строится над датасетом и показывается в отчётах. Общие отказы и порядок подтверждения через `confirm` описаны в разделе `start`.

### `list_charts`

**Назначение.** Список графиков портала. Вызывайте перед созданием графика, чтобы не сделать дубль, и чтобы найти график для отчёта.

**Параметры.**
- `limit` — целое от 1 до 50, по умолчанию 20. Размер страницы; больше 50 сводится к 50.
- `offset` — целое от 0, по умолчанию 0. Округляется вниз до кратного `limit`.

**Результат.** `charts` — список `{id, chart_name, viz_type, dataset_id, description}`, описание обрезано до 200 символов. Ещё `total`, `limit`, `offset` (фактическое смещение) и `has_more`. При `has_more: true` запросите следующую страницу с `offset`, большим на `limit`.

**Ошибки.** Нет права доступа к BI — «Access denied: ACTION_BIC_ACCESS is required.». BI не ответил — «The BI request could not be completed right now», повторите позже.

### `get_chart`

**Назначение.** Конфигурация одного графика: название, описание, тип, датасет, владельцы, отчёты и поля запроса. Вызывайте перед `replace_chart_config`: тот заменяет конфигурацию целиком.

**Параметры.**
- `chartId` — целое от 1, обязательный. `id` из `list_charts`.

**Результат.** `id`, `name`, `description`, `viz_type`, `dataset_id`, `datasource_type`, `params`, `owners`, `dashboards`. В `params` остаются только поля запроса: метрики, измерения, колонки, ось X, фильтры, `row_limit`, `time_range` и похожие; оформление убрано. `dashboards` — список `{id, title}` отчётов с этим графиком; здесь `id` — идентификатор отчёта в BI, а не `id` отчёта Битрикс24 из `list_dashboards`.

**Ошибки.** Нет права доступа к BI. Пустой `chartId`. График не найден или BI не ответил — «The BI request could not be completed right now».

### `create_chart`

**Назначение.** Создаёт график над существующим датасетом. Типы: `bar`, `line`, `scatter`, `pie`, `table`, `big_number`. Порядок работы: выберите датасет через `list_datasets`; возьмите настоящие имена колонок — у физического датасета через `get_bi_table_schema`, у виртуального из SELECT его `sql`; выберите колонку даты для `temporalColumn`; затем вызовите инструмент. Не придумывайте имена колонок: они чувствительны к регистру.

**Параметры.**
- `name` — строка, обязательный, непустой. Название графика.
- `datasetId` — целое от 1, обязательный. `id` из `list_datasets`.
- `vizType` — обязательный, один из типов выше.
- `temporalColumn` — строка, обязательный. Колонка даты: по ней график реагирует на фильтр даты отчёта.
- `metrics` — список `{column, aggregate, label}`; `aggregate` — `SUM`, `AVG`, `COUNT`, `COUNT_DISTINCT`, `MIN` или `MAX`. Нужен всем типам, кроме `table` без агрегации; `pie` и `big_number` берут ровно одну метрику.
- `dimensions` — список колонок группировки. Для `pie` нужна хотя бы одна.
- `xAxis` — колонка даты для `bar`, `line`, `scatter`; обычно равна `temporalColumn`. Без неё берётся первая колонка из `dimensions`.
- `filters` — список `{column, operator, value}`. Операторы: `=`, `!=`, `<`, `>`, `<=`, `>=`, `in`, `not_in`, `like`, `is_null`, `is_not_null`, `between`. Колонки дат фильтруйте только через `between`.
- `description` — строка, описание графика.
- `rowLimit` — целое от 1 до 50000. По умолчанию 100 для `pie`, 1000 для `table`, иначе 10000.
- `sortBy` — `metric` (первая метрика) или `xAxis`; `sortDirection` — `asc` или `desc` (по умолчанию). `bar`, `line`, `scatter` — только без второго измерения; `pie` — только `metric` по убыванию; `table` с метриками — `metric`. `xAxisTitle`, `yAxisTitle` — подписи осей `bar`, `line`, `scatter`, до 100 символов. `showLegend` — `false` скрывает легенду, `legendPosition` — `top`, `bottom`, `left` или `right` (`bar`, `line`, `scatter`, `pie`). `numberFormat` — формат чисел `SMART_NUMBER`, `,d`, `,.1f`, `,.2f`, `.1%`, `.2%`, `$,.2f` или `.3s` (кроме `table`). Без этих полей оформление по умолчанию; поле не для этого типа — отказ.

**Результат.** `id`, `name`, `viz_type`, `dataset_id` нового графика.

**Ошибки.** BI Конструктор выключен на тарифе — «BI Builder feature is not enabled on this portal.». Нет права доступа к BI или права на редактирование отчётов. Неверная конфигурация — текст называет причину: неизвестный `vizType`, нет `temporalColumn`, не хватает метрики или измерения, неверный элемент `metrics` или `filters`. BI не ответил — «The BI request could not be completed right now».';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_MCP_CHARTS_2'] = '## Справка MCP: правка и удаление графиков

### `update_chart_metadata`

**Назначение.** Меняет название и описание графика. Тип, датасет и поля запроса не меняет: для них есть `replace_chart_config`. Работает в два шага с `confirm`.

**Параметры.**
- `chartId` — целое от 1, обязательный.
- `name` — строка, непустая. Без неё название не меняется.
- `description` — строка. Пустая строка очищает описание; без параметра описание не меняется.
- `confirm` — `true` только после явного согласия пользователя.

Передайте хотя бы одно из `name` и `description`.

**Результат.** Без подтверждения — предпросмотр с `name` и `description` в виде `{old, new}`. С подтверждением — `id`, `name` и `description`, если его передали.

**Ошибки.** BI Конструктор выключен на тарифе. Нет права доступа к BI. Нечего менять — «Nothing to update». Пустое `name`. Нет права на редактирование ни одного отчёта с этим графиком, в том числе у графика без отчётов, — «You can edit this chart only if you have edit rights on at least one dashboard that uses it.». График не найден или BI не ответил — «The BI request could not be completed right now».

### `replace_chart_config`

**Назначение.** Полностью заменяет конфигурацию графика: тип, датасет, метрики, измерения, ось X, фильтры, `rowLimit` и колонку даты. Поле, которое вы не передали, получает значение по умолчанию, а не прежнее. Поэтому сначала прочитайте график через `get_chart` и передайте всё, что нужно сохранить. Название и описание не меняет. Работает в два шага с `confirm`.

**Параметры.**
- `chartId` — целое от 1, обязательный.
- `datasetId`, `vizType`, `temporalColumn` — обязательные, как у `create_chart`.
- `metrics`, `dimensions`, `xAxis`, `filters`, `rowLimit`, `sortBy`, `sortDirection`, `xAxisTitle`, `yAxisTitle`, `showLegend`, `legendPosition`, `numberFormat` — как у `create_chart`.
- `confirm` — `true` только после явного согласия пользователя.

**Результат.** Без подтверждения — предпросмотр с `name`, `newVizType`, `newDatasetId` и `impact`. С подтверждением — `id`, `name`, `viz_type`.

**Ошибки.** Те же, что у `update_chart_metadata`, кроме «Nothing to update». Неверная конфигурация — текст называет причину, как у `create_chart`.

### `delete_chart`

**Назначение.** Удаляет график навсегда и убирает его из всех отчётов. Сами отчёты и их другие графики остаются. Работает в два шага с `confirm`.

**Параметры.**
- `chartId` — целое от 1, обязательный.
- `confirm` — `true` только после явного согласия пользователя.

**Результат.** Без подтверждения — предпросмотр с `name`, `dashboards` — отчётами с графиком — и `impact`. С подтверждением — `{deleted: true, id, name}`. График уже удалён — `deleted: true` и `already_deleted: true`.

**Ошибки.** BI Конструктор выключен на тарифе. Нет права доступа к BI. Нет права на редактирование ни одного отчёта с этим графиком. Превышен лимит необратимых операций — «Destructive limit exceeded». BI не ответил — «The BI request could not be completed right now».';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_MCP_CHARTS_TITLE'] = 'Справка MCP: графики';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_MCP_DASHBOARDS_1'] = '## Справка MCP: набор `bi_dashboards`

Отчёт — дашборд BI Конструктора; `id` Битрикс24 берите из `list_dashboards`/`create_dashboard`. Общие отказы и правила `confirm` описаны в `start`.

### `list_dashboards`

**Назначение.** Список доступных для просмотра отчётов; найдите отчёт перед работой.

**Параметры.**
- `query` — необязательная строка. Подстрока названия или описания отчёта.
- `offset` — целое от 0, по умолчанию 0. Сколько отчётов пропустить; страница — до 50 отчётов.

**Результат.** `dashboards` — список `{id, title, type, description, requiresScope}`, затем `has_more` и `total` — всего отчётов, доступных пользователю. При `has_more: true` повторите с `offset` +50. `requiresScope: true` — привязка к объекту (поток задач, шаблон бизнес-процесса); сначала `search_dashboard_parameters`.

**Ошибки.** Только общие. Пользователь без прав на отчёты получает пустой список.

### `search_dashboard_parameters`

**Назначение.** Значения параметров отчёта: какие объекты пользователь может выбрать для отчёта с `requiresScope: true`. Данные не запрашивает.

**Параметры.**
- `dashboardId` — обязательное целое ≥1.
- `search` — строка до 200 символов. Подстрока названия значения, без учёта регистра.
- `offset` — целое, по умолчанию 0. Смещение страницы значений, когда у параметра `hasMore: true`.

**Результат.** `dashboardId`, `required` и `parameters` — список `{paramCode, paramTitle, availableValues, offset, hasMore}`; в `availableValues` — `id` и `name` значения. `required: false` — параметров нет, сразу `get_dashboard_meta`. Иначе покажите значения и передайте выбор в `urlParams`: `{"<paramCode>": <id>}`.

**Ошибки.** Отчёта нет — «Dashboard not found.». Нет права на просмотр отчёта — «Access denied.». Отчёт Маркета без действующей подписки или отчёт, закрытый на тарифе, — отказ доступа с причиной в тексте.

### `get_dashboard_meta`

**Назначение.** Структура отчёта: графики с агрегатами и доступные фильтры, без строк данных. После `list_dashboards`.

**Параметры.**
- `dashboardId` — обязательное целое ≥1.
- `appliedFilters` — список `{name, value}`. Период: `name` — `period`, `value` — `{"from":"YYYY-MM-DD","to":"YYYY-MM-DD"}`, не длиннее 366 дней. Фильтр по колонке: `name` — колонка из `available_filters[].column`, `value` — список значений.
- `urlParams` — объект значений параметров отчёта, например `{"tasks_flows_flow_id": 28}`. Глобальные параметры, например `current_user`, сервер подставляет сам.

**Результат.** `dashboard` — `{id, title}`; `caller_filters` — применённые фильтры; `charts` — графики с полями `id`, `name`, `kind`, `viz_label`, `tab_path`, `description`, `stats`, `stats_omitted`, `column_descriptions`; `available_filters` — фильтры с полями `name`, `kind`, `column`, `default`, `passthrough`, `allowed_values`. Вид фильтра `kind`: `date_range`, `values_list` или `grain`. Иногда есть `meta` с `period`, `charts_with_stats`, `charts_total`; ещё верхнеуровневый `filter_coverage`.

**Ошибки.**
- Отчёта нет или нет доступа — как у `search_dashboard_parameters`.
- BI или отчёт ещё готовится — «BI is preparing» или «Dashboard is preparing». Повторите чуть позже.
- Отчёт временно недоступен — «Dashboard is temporarily unavailable». Повторите или выберите другой отчёт.
- Достигнут предел экземпляров BI Конструктора на ключ лицензии — «Maximum number of BI Builder instances reached».
- Неизвестное имя фильтра — `unknown_filter_names` со списком `validFilterColumns`. Неверный период — текст «Invalid period filter» или «Period exceeds 1 year».
- Нет обязательного параметра отчёта — `missing_url_parameter`; неверное значение — `invalid_url_parameter`. В ответе есть `availableValues`: покажите их пользователю.
- BI отклонил запрос с понятной причиной — текст причины без изменений.

### `get_dashboard_layout`

**Назначение.** Читает раскладку без изменений, включая опубликованный отчёт; контракт — `start`.

**Параметры.** `dashboardId` — обязательное целое ≥1, идентификатор отчёта в Битрикс24.

**Результат.** `id`, `published`, `version`, `layout`, `warnings` по `start`.

**Ошибки.** Нет отчёта/права просмотра/подписки Маркета; тариф закрывает отчёт; выключены флаг/BI/тариф; BI недоступен; нет/битый источник, графики без раскладки, превышен предел источника/узлов/глубины/ответа. Повреждённое дерево — `warnings`. Общие отказы — `start`.

### `apply_dashboard_layout`

**Назначение.** Атомарно перезаписывает раскладку пакетом из `start`, без `confirm`/согласия пользователя.

**Параметры.** `dashboardId` — обязательное целое ≥1; `operations` — обязательный список 1..50, добавлений ≤10; `version` — строка, обязательна для записи; `dryRun` — boolean, false по умолчанию; true — прогноз без записи, версия необязательна. Схема — `start`.

**Результат.** `id`, `published`, `version`, `layout`, `warnings`, `dryRun`, `changed`, `baseVersion`, `summary` по `start`: при записи `version` совпадает с версией при следующем чтении; при `dryRun` это прогноз, сохранённая версия не меняется.

**Ошибки.** Нет отчёта/прав BI/правки, выключены тариф/флаг, системный/Маркета, BI недоступен. Опубликованный при записи — создайте REST `biconnector.builder.dashboard.copy`; dryRun разрешён. Источник/структура/пределы, операция: `index`, `operation`, `reason`; нет/недоступен график — одинаково; `version_required`, `no_changes`. При `stale`/`busy` и `write_unknown` перечитайте перед повтором. Все отказы и риск перезаписи UI — `start`.';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_MCP_DASHBOARDS_2'] = '## Справка MCP: данные и правка отчётов

### `get_chart_data`

**Назначение.** Строки данных до 5 графиков отчёта за один вызов. После `get_dashboard_meta`, только для конкретных строк: имён, топа записей, значений колонки; для сводки достаточно `stats` этого вызова.

**Параметры.**
- `dashboardId` — обязательное целое ≥1.
- `chartIds` — список от 1 до 5 `id` графиков из `get_dashboard_meta`, обязательный.
- `appliedFilters` — список `{name, value}`, обязательный. Те же фильтры, что в `get_dashboard_meta`; без периода пользователя опустите `period` — действует период отчёта по умолчанию.
- `urlParams` — те же, что в `get_dashboard_meta`.
- `rowLimit` — целое от 1 до 300, по умолчанию 20. Строк на график.
- `offset` — целое от 0, по умолчанию 0. Следующая страница: +`rowLimit`, пока `has_more: true`.
- `sortBy` — колонка из `column_descriptions` для сортировки до обрезки.
- `sortOrder` — `asc` или `desc`, по умолчанию `desc`. Без `sortBy` не действует.

**Результат.** `applied_filters`, `dashboard` с `title`, `charts` и `filter_coverage`. У графика: `id`, `name`, `kind`, `viz_label`, `tab_path`, `description`, `column_descriptions`, `stats`, `slice_stable`, `columns`, `data`, `offset`, `row_limit`, `total_rows`, `has_more`. `stats`: `full` — весь график, `slice` — строки ответа. `slice_stable: false` — порядок не определён; предупредите о неполной выборке. Не найденные графики — `missing_chart_ids`.

**Ошибки.** Те же, что у `get_dashboard_meta`. Больше 5 графиков — «Too many charts requested». Не нашёлся ни один график — «None of the requested charts were found». Ошибка запроса графика в BI — «Dashboard is temporarily unavailable».

### `get_filter_values`

**Назначение.** Значения `values_list` по частоте для выбора пользователем.

**Параметры.**
- `dashboardId` — обязательное целое ≥1.
- `filterColumn` — обязательная строка. Колонка из `available_filters[].column`, а не название фильтра на экране.
- `search` — строка до 200 символов. Подстрока значения, без учёта регистра.
- `appliedFilters` — как в `get_dashboard_meta`: сужают значения.
- `urlParams` — как в `get_dashboard_meta`.
- `limit` — целое от 1 до 50, по умолчанию 20.

**Результат.** `column`, `values_for_display` — значения для показа пользователю, `values_for_filter` — точные значения, `has_more`. В `appliedFilters[].value` берите `values_for_filter` без изменений.

**Ошибки.** Те же, что у `get_dashboard_meta`. Пустой `filterColumn` — «filterColumn is required». Неизвестная колонка — `unknown_filter_names`.

### `create_dashboard`

**Назначение.** Создаёт пустой черновик, скрытый до `publish_dashboard`. Графики/фильтры — `set_dashboard_content`.

**Параметры.**
- `name` — обязательная непустая строка; `description` — как у `dashboard.add`, только новому отчёту.

**Результат.** Новый отчёт: `id`, `name`, `published: false`. Свой с тем же названием: `reused: true`, без дубля и смены описания; `published` — текущий статус. Если BI не готов: отчёт — в Битрикс24, связь с BI — позже.

**Ошибки.** BI Конструктор выключен на тарифе — «BI Builder feature is not enabled on this portal.». Пустое `name`. Нет права доступа к BI или права на редактирование отчётов. Нет групп отчётов, доступных пользователю для редактирования. BI не ответил — «The BI request could not be completed right now».

### `update_dashboard_metadata`

**Назначение.** Переименовывает отчёт-черновик. Графики/фильтры/раскладку/публикацию сохраняет. Два шага с `confirm`.

**Параметры.**
- `dashboardId` — обязательное целое ≥1.
- `name`, `description` — как у `dashboard.update`, хотя бы одно.
- `confirm` — `true` только после явного согласия пользователя.

**Результат.** Без подтверждения — предпросмотр с `name` в виде `{old, new}` и `impact`. С подтверждением — `id`, `name`, `published`.

**Ошибки.** Отчёт опубликован — отказ на предпросмотре: «Dashboard is published and cannot be edited in place». Копия-черновик — только REST `biconnector.builder.dashboard.copy`. Альтернатива с явным согласием: `unpublish_dashboard`, правка, затем `publish_dashboard`.

Общие отказы записи MCP — в `start`.';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_MCP_DASHBOARDS_3'] = '## Справка MCP: содержимое, публикация и удаление отчётов

### `set_dashboard_content`

**Назначение.** Полностью заменяет раскладку графиков и/или фильтры черновика: передавайте весь список. Название/публикацию сохраняет. Два шага с `confirm`.

**Параметры.**
- `dashboardId` — обязательное целое ≥1.
- `charts` — весь список графиков отчёта. Элемент: `chartId` — обязательный; `width` — от 1 до 12, по умолчанию 6; `height` — от 10 до 200, по умолчанию 50; `sliceName` — подпись графика в отчёте. Порядок слева направо; при сумме ширин >12 — новая строка.
- `filters` — весь список фильтров. Элемент: `name` — обязательный; `filterType` — обязательный: `time_range`, `value` или `range`; `datasetId` и `column` — для `value` и `range`; `chartIds` — графики фильтра, по умолчанию все графики вызова; `defaultValue` — для `time_range`, обязательный, например `Last quarter` или `2024-01-01 : 2024-03-31`.
- `confirm` — по правилам `start`.

Нужны `charts` и/или `filters`, всегда `time_range`. Первые графики — `charts` и `filters` вместе; период не назван — `Last quarter`.

**Результат.** Без подтверждения — предпросмотр с `name`, `impact`, `charts_count` и `filters_count`. С подтверждением — `id`, `name`, `published`, `charts_count`, `filters_count` (null для непереданной части).

**Ошибки.** Нет ни `charts`, ни `filters` — «Nothing to update». В `filters` нет `time_range` с непустым `defaultValue`. Переданы только `charts`, а в отчёте нет фильтра `time_range`. Неверный элемент `charts` или `filters` — текст называет номер элемента и причину. Опубликованный — тот же отказ уже на предпросмотре и тот же выбор копии/снятия публикации, что у `update_dashboard_metadata`; остальные — общие отказы записи MCP в `start`.

### `publish_dashboard`

**Назначение.** Публикует черновик для других пользователей; повтор ничего не меняет. Графики/фильтры/название сохраняет. Два шага с `confirm`.

**Параметры.**
- `dashboardId` — обязательное целое ≥1.
- `confirm` — по правилам `start`.

**Результат.** Без подтверждения — предпросмотр с `name` и `impact`. С подтверждением — `id`, `name`, `published: true`.

**Ошибки.** В отчёте нет фильтра `time_range` — сначала добавьте его через `set_dashboard_content`. Остальные — общие отказы записи MCP в `start`.

### `unpublish_dashboard`

**Назначение.** Скрывает отчёт от других, возвращает в черновики; все публичные ссылки отзываются навсегда. Черновик не меняет. После сбоя повтор продолжит с упавшего шага. Два шага с `confirm`.

**Параметры.**
- `dashboardId` — обязательное целое ≥1.
- `confirm` — по правилам `start`.

**Результат.** Без подтверждения — предпросмотр с `name` и `impact`. С подтверждением — `id`, `name`, `published: false`.

**Ошибки.** Превышен лимит необратимых операций — «Destructive limit exceeded». Сбой шага — текст называет шаги, которые уже выполнены. Остальные — общие отказы записи MCP в `start`.

### `delete_dashboard`

**Назначение.** Навсегда удаляет собственный отчёт Битрикс24, кроме системных и Маркета. Графики остаются. Два шага с `confirm`.

**Параметры.**
- `dashboardId` — обязательное целое ≥1.
- `confirm` — по правилам `start`.

**Результат.** Без подтверждения — предпросмотр с `name` и `impact`. С подтверждением — `{deleted: true, id, name}`. Отчёт уже удалён — `deleted: true` и `already_deleted: true`. Есть копии — оба шага ничего не удаляют: `requiresConfirmation: false`, `possible: false`, `reason: "has_copies"`; сообщите пользователю о запрете.

**Ошибки.** Нет права на удаление отчёта — «Access denied: ACTION_BIC_DASHBOARD_DELETE is required to delete dashboards.». Превышен лимит необратимых операций — «Destructive limit exceeded». Остальные — общие отказы записи MCP в `start`.

### `get_bi_guide`

**Назначение.** Этот гид: оглавление или раздел. Инструмент есть во всех наборах BI.

**Параметры.**
- `section` — необязательная строка. Идентификатор раздела из оглавления. Без него инструмент отдаёт оглавление.

**Результат.** Markdown: оглавление с правилами/разделами/байтами или текст раздела; после `---` — `revision`, `language`, `next`. Передавайте `section`=`next` до `—`.

**Ошибки.** Неизвестный раздел — текст с перечнем допустимых разделов. Раздел повреждён в этой редакции модуля — повтор не поможет, читайте другие разделы. Инструмента нет в списке, если гид выключен или у пользователя нет доступа к BI.';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_MCP_DASHBOARDS_TITLE'] = 'Справка MCP: отчёты';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_MCP_DATASETS_1'] = '## Справка MCP: набор `bi_datasets`

Инструменты датасетов. Датасет — источник данных графика: физическая таблица BI или виртуальный датасет на SQL. Общие отказы и порядок подтверждения через `confirm` описаны в разделе `start`.

### `list_datasets`

**Назначение.** Список датасетов портала. Вызывайте перед созданием датасета, чтобы не сделать дубль, и чтобы выбрать датасет для графика.

**Параметры.**
- `limit` — целое от 1 до 50, по умолчанию 20. Размер страницы; больше 50 сводится к 50.
- `offset` — целое от 0, по умолчанию 0. Округляется вниз до кратного `limit`.

**Результат.** `datasets` — список `{id, table_name, schema, is_virtual, description, sql_preview}`; `schema` и `sql_preview` есть не всегда, описание и SQL обрезаны до 200 символов. Ещё `total`, `limit`, `offset` и `has_more`.

**Ошибки.** Нет права доступа к BI — «Access denied: ACTION_BIC_ACCESS is required.». BI не ответил — «The BI request could not be completed right now».

### `get_dataset`

**Назначение.** Полное описание одного датасета с колонками. Только чтение.

**Параметры.**
- `datasetId` — целое от 1, обязательный. `id` из `list_datasets`.

**Результат.** `id`, `table_name`, `description`, `is_virtual`, `sql` и `columns` — список `{name, type, is_dttm, verbose_name, description}`; последние два поля есть не всегда. `is_dttm: true` — колонка даты.

**Ошибки.** BI Конструктор выключен на тарифе. Нет права доступа к BI. Пустой `datasetId`. Датасета нет — «Dataset with id=… was not found». BI не ответил — «The BI request could not be completed right now».

### `create_virtual_dataset`

**Назначение.** Создаёт виртуальный датасет: выборку колонок одной физической таблицы BI. Порядок: найдите таблицу через `list_bi_tables`, посмотрите колонки через `get_bi_table_schema`, проверьте через `list_datasets`, что имя свободно.

**Параметры.**
- `datasetName` — строка, обязательный. Имя, уникальное на портале.
- `sourceTable` — строка, обязательный. Таблица из `list_bi_tables`.
- `columns` — список строк с именами из схемы таблицы, обязательный. Builder обрезает пробелы по краям и удаляет пустые строки; нужна хотя бы одна оставшаяся строка. Дополнительная проверка BI требует имена по шаблону `^[A-Za-z_][A-Za-z0-9_]*$`: неподходящее имя вызывает отказ; повторы удаляются. Это правило выполнения, а не `pattern` в схеме каталога.
- `sourceSchema` — строка. Схема таблицы; без неё — схема BI по умолчанию.

**Результат.** `id`, `name`, `sql`, `source_table`, `source_schema`, `columns` нового датасета.

**Ошибки.** BI Конструктор выключен на тарифе. Нет права доступа к BI или права на редактирование отчётов. Пустой `datasetName`, `sourceTable` или список колонок. Датасет с таким именем уже есть — текст называет его `id`: выберите другое имя или используйте этот датасет. BI не ответил — «The BI request could not be completed right now».

### `create_dataset_from_sql`

**Назначение.** Создаёт виртуальный датасет из своего запроса SELECT: соединения, агрегаты, вычисляемые колонки, подзапросы. Для простой выборки колонок одной таблицы берите `create_virtual_dataset`.

**Параметры.**
- `datasetName` — строка, обязательный. Имя, уникальное на портале.
- `sql` — строка, обязательный. Один SELECT для базы BI на Trino. Таблицы указывайте как `"bitrix24"."TABLE_NAME"`.

**Результат.** `id`, `name` и сохранённый `sql` нового датасета.

**Ошибки.** Те же, что у `create_virtual_dataset`; вместо пустого `sourceTable` — пустой `sql`.';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_MCP_DATASETS_2'] = '## Справка MCP: правка и удаление датасетов

### `update_dataset`

**Назначение.** Меняет SQL, имя или набор колонок своего датасета. Список заменяет прежний целиком: колонки, которых нет в списке, удаляются, и графики на них могут сломаться. Сначала прочитайте датасет через `get_dataset`. Работает в два шага с `confirm`.

**Параметры.**
- `datasetId` — целое от 1, обязательный.
- `columns` — полный список колонок, необязательный, хотя бы одна. Элемент: `name` — непустая строка после обрезки пробелов; `type` — `INT`, `STRING`, `DOUBLE`, `DATE` или `DATETIME`.
- `sql` — новый запрос датасета из SQL: один `SELECT` только на чтение. Не передан — прежний. Колонки перечитываются из нового запроса. Если графикам не хватает настоящей колонки или её тип несовместим с агрегатом, вызов отказывает с именами графиков и колонок и проверяет восстановление; без успешного чтения прежнее состояние не подтверждено.
- `datasetName` — новое уникальное имя, только для датасета из SQL. `sql` и `datasetName` независимы. Физическому датасету можно менять `columns`; прежнее имя после обрезки пробелов — без изменений. Нужно хотя бы одно из `columns`, `sql`, `datasetName`.
- `confirm` — `true` только после явного согласия пользователя.

**Результат.** Без подтверждения — предпросмотр с `name`, `columns` и `impact`. С подтверждением — `{updated: true, id, name, columns}`. Если передан `sql`, ответ также содержит сохранённый `sql`. В предпросмотре при переданном `sql` тоже есть `sql`.

**Ошибки.** BI Конструктор выключен на тарифе. Нет права доступа к BI или права на редактирование отчётов. Пустой `datasetId` или список колонок. Колонка без имени или с неподдерживаемым типом. Датасета нет — «Dataset with id=… was not found». Пользователь не владелец датасета — «You can modify or delete only datasets you own.». BI не ответил — «The BI request could not be completed right now». Неверный SQL, несовместимые зависимости графиков, занятое или слишком длинное имя, неподтверждённое сохранение или восстановление — отказ; подробности ниже.

Сначала сохраняется и проверяется `sql`, затем `datasetName`, затем переданный `columns` целиком заменяет набор колонок после перечитывания SQL. Для одной смены запроса не передавайте `columns`. Имя датасета — не более 250 символов. Имена колонок при обновлении обрезаются по краям и не могут быть пустыми; ограничения идентификаторов при создании из таблицы сюда не переносятся. Если меняются `sql` или `datasetName`, успешный ответ содержит фактически сохранённые имя и колонки, а при передаче `sql` — также сохранённый запрос. При изменении только `columns` ответ перечисляет запрошенный набор; типы уже существующих колонок сохраняются. Перечитайте датасет для проверки фактических типов и регистра имён. Если BI не поддерживает сохранение SQL или имени, операция отказывает и проверяет восстановление. После ошибки записи или неизвестного исхода сначала перечитайте датасет: без успешного чтения восстановление не подтверждено. Автоматического контроля параллельных изменений нет.

`COUNT(*)` не требует физической колонки `*`. `COUNT` настоящего поля требует это поле; `SUM` требует его наличия и числового типа.

При включённых правах на таблицы подтверждённая запись нового `sql` сначала проверяет источники от имени автора через существующий SQL Lab без чтения строк. Явный отказ `SQLLAB_ACCESS_DENIED` останавливает запись: REST возвращает `ACCESS_DENIED` (403), `reason: dataset_sql_source_access_denied`; MCP — текст причины. Закрытая таблица, скрытая ошибкой `TABLE_NOT_FOUND`, неотличима от несуществующей: REST возвращает `INVALID_ARGUMENT` (400), а не отказ с этим reason. Сам по себе HTTP 403 этот reason не определяет. Любая ошибка проверки останавливает запись. При выключенных правах на таблицы сохраняется прежний путь без этой проверки. Запись SQL от имени автора — дополнительный рубеж. После ошибки источника при записи восстановление подтверждается чтением; без него не обещайте восстановление.

Для REST: `INVALID_ARGUMENT` — неверный SELECT, SQL или смена имени физического датасета, слишком длинное имя или несовместимые зависимости графиков; при нарушении зависимостей поле `validation[].field` — `sql`. `DOMAIN_RULE` — занятое имя или BI не сохранил запрошенные SQL/имя. `FEATURE_DISABLED` — в том числе старый BI-прокси без поддержки восстановления. `BI_UNAVAILABLE` — сбой BI или неподтверждённое восстановление. Сначала прочитайте текст и `retryAfter`, если он есть; повтор той же записи до сверки чтением небезопасен.

### `delete_dataset`

**Назначение.** Удаляет датасет навсегда. Графики на этом датасете сломаются: удалите их или переведите на другой датасет заранее. Работает в два шага с `confirm`.

**Параметры.**
- `datasetId` — целое от 1, обязательный.
- `confirm` — `true` только после явного согласия пользователя.

**Результат.** Без подтверждения — предпросмотр с `name` и `impact`. С подтверждением — `{deleted: true, id, name}`. Датасет уже удалён — `deleted: true` и `already_deleted: true`.

**Ошибки.** BI Конструктор выключен на тарифе. Нет права доступа к BI или права на редактирование отчётов. Пользователь не владелец датасета. Превышен лимит необратимых операций — «Destructive limit exceeded». BI не ответил — «The BI request could not be completed right now».';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_MCP_DATASETS_TITLE'] = 'Справка MCP: датасеты';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_MCP_TABLES_1'] = '## Справка MCP: набор `bi_tables`

Инструменты таблиц BI и запросов SQL. Все три инструмента требуют права на редактирование отчётов. Общие отказы описаны в разделе `start`.

### `list_bi_tables`

**Назначение.** Список физических таблиц базы BI. Помогает выбрать источник для виртуального датасета.

**Параметры.**
- `schema` — строка. Схема; без неё — схема BI по умолчанию.
- `limit` — целое от 1 до 50, по умолчанию 20.
- `offset` — целое от 0, по умолчанию 0. Для следующей страницы прибавьте `limit`.

**Результат.** `tables` — список `{name, type, schema}`; `type` и `schema` есть не всегда. Ещё `database_id`, `total`, `limit`, `offset` и `has_more`.

**Ошибки.** Нет права на редактирование отчётов — «Access denied: report editing permission (ACTION_BIC_DASHBOARD_EDIT) is required to browse BI tables.». BI не ответил — «The BI request could not be completed right now».

### `get_bi_table_schema`

**Назначение.** Колонки одной таблицы BI: имена и типы. Имена чувствительны к регистру: передавайте их дальше без изменений.

**Параметры.**
- `tableName` — строка, обязательный. Таблица из `list_bi_tables`.
- `schema` — строка. Схема; без неё — схема BI по умолчанию.

**Результат.** `tableName`, `schema` и `columns` — список `{name, type, nullable}`.

**Ошибки.** Нет права на редактирование отчётов. Пустой `tableName`. BI не ответил — «The BI request could not be completed right now».

### `execute_sql`

**Назначение.** Выполняет запрос SELECT только на чтение в базе BI через SQL Lab и возвращает строки. Подходит для разовых вопросов к данным без создания датасета или графика. Сначала узнайте таблицы и колонки через `list_bi_tables` и `get_bi_table_schema`.

**Параметры.**
- `sql` — строка, обязательный. Один SELECT для базы BI на Trino, до 50000 символов. Таблицы указывайте как `"bitrix24"."TABLE_NAME"`.
- `limit` — целое от 1 до 10000, по умолчанию 1000. Наибольшее число строк.

**Результат.** `columns` — имя и тип колонок, `rows`, `rowCount` и применённый `limit`.

**Ошибки.** Нет права на редактирование отчётов. Пустой или слишком длинный `sql`. Нет пользователя BI для запроса. Ошибка SQL Lab — синтаксис, таймаут, доступ к таблице — приходит с текстом причины: исправьте запрос и повторите.';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_MCP_TABLES_TITLE'] = 'Справка MCP: таблицы BI и SQL';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_REST_CATALOG_1'] = '## Справка REST: ресурс `catalog`

Общие правила ответа и кодов отказа описаны в начале раздела `ref-rest-dashboard`.

### `biconnector.builder.catalog.get`

**Назначение.** Перечень методов `biconnector.builder.*` с кодами отказа каждого метода. `parameters` — самостоятельная JSON Schema аргументов каждого метода; локальные `$ref` разрешаются внутри этого объекта. Проверяйте `required`, `additionalProperties` и `x-domain-rule`. `error_codes` перечисляет коды, а условия отказов описаны в справке метода. REST сразу пишет данные и не принимает MCP-параметр `confirm`. Метод описывает API, а не данные портала, поэтому не требует ни BI Конструктора, ни прав пользователя. Методы функции, выключенной для пользователя, в перечень не попадают. Схема задаёт структурные ограничения и `x-domain-rule`; справка описывает дополнительные проверки при выполнении. Например, ограничение имени при обновлении до 250 символов проверяет операция, но `maxLength` в схеме нет.

**Параметры.** Нет.

**Результат.** `methods` — список `{method, error_codes, parameters}`, упорядоченный по имени метода. Методов полей и самого `biconnector.builder.catalog.get` в списке нет.

**Ошибки.**
- `RATE_LIMIT_EXCEEDED` (429) — превышен лимит вызовов. Повторите позже.';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_REST_CATALOG_TITLE'] = 'Справка REST: каталог методов';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_REST_CHART_1'] = '## Справка REST: ресурс `chart`

Общие правила ответа и кодов отказа описаны в начале раздела `ref-rest-dashboard`. Методы чтения проверяют только право доступа к BI. Изменить или удалить график может пользователь с правом на редактирование хотя бы одного отчёта с этим графиком.

### `biconnector.builder.chart.list`

**Назначение.** Список графиков портала. Ответ как у `list_charts`.

**Параметры.**
- `limit` — целое от 1 до 50, по умолчанию 20. Размер страницы.
- `offset` — целое от 0, по умолчанию 0. Округляется вниз до кратного `limit`.

**Результат.** `charts` — список `{id, chart_name, viz_type, dataset_id, description}`. Ещё `total`, `limit`, `offset` — фактическое смещение — и `has_more`.

**Ошибки.** `ACCESS_DENIED` — нет права доступа к BI; `FEATURE_DISABLED`, `BI_UNAVAILABLE` — BI не ответил; `INVALID_ARGUMENT`; `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.chart.get`

**Назначение.** Конфигурация одного графика. Ответ как у `get_chart`. Вызывайте перед `biconnector.builder.chart.config.set`: тот заменяет конфигурацию целиком.

**Параметры.**
- `chartId` — целое от 1, обязательный. `id` из `biconnector.builder.chart.list`.

**Результат.** `id`, `name`, `description`, `viz_type`, `dataset_id`, `datasource_type`, `params`, `owners`, `dashboards` — поля описаны у `get_chart` в разделе `ref-mcp-charts`.

**Ошибки.** `ACCESS_DENIED` — нет права доступа к BI; `FEATURE_DISABLED`; `NOT_FOUND` — запрошенный график не найден; `BI_UNAVAILABLE` — BI не ответил или его ответ не позволяет определить запрошенный график; `INVALID_ARGUMENT` — неверный `chartId`; `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.chart.add`

**Назначение.** Создаёт график над существующим датасетом. Ответ как у `create_chart`. Новый график не стоит ни в одном отчёте: добавьте его методом `biconnector.builder.dashboard.content.set`. Порядок выбора датасета и колонок описан у `create_chart` в разделе `ref-mcp-charts`.

**Параметры.**
- `name` — непустая строка, обязательный. Название графика.
- `datasetId` — целое от 1, обязательный. `id` из `biconnector.builder.dataset.list`.
- `vizType` — обязательный: `bar`, `line`, `scatter`, `pie`, `table` или `big_number`.
- `temporalColumn` — строка, обязательный. Колонка даты: по ней график реагирует на фильтр даты отчёта.
- `metrics`, `dimensions`, `xAxis`, `filters`, `rowLimit`, `sortBy`, `sortDirection`, `xAxisTitle`, `yAxisTitle`, `showLegend`, `legendPosition`, `numberFormat` — как у `create_chart`.
- `description` — строка, по умолчанию пустая. Описание графика.

**Результат.** `id`, `name`, `viz_type`, `dataset_id` нового графика.

**Ошибки.** `ACCESS_DENIED` — нет права доступа к BI или права на редактирование отчётов; `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT` — неверная конфигурация, текст называет причину; `RATE_LIMIT_EXCEEDED`.';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_REST_CHART_2'] = '## Справка REST: правка графиков и данные

### `biconnector.builder.chart.update`

**Назначение.** Меняет название и описание графика. Тип, датасет и поля запроса не меняет: для них есть `biconnector.builder.chart.config.set`. Ответ как у `update_chart_metadata` с подтверждением.

**Параметры.**
- `chartId` — целое от 1, обязательный.
- `name` — непустая строка. Без неё название не меняется.
- `description` — строка. Пустая строка очищает описание; без параметра описание не меняется.

Передайте хотя бы одно из `name` и `description`.

**Результат.** `id`, `name` и `description`, если его передали.

**Ошибки.** `ACCESS_DENIED` — нет права доступа к BI или права на редактирование ни одного отчёта с этим графиком, в том числе у графика без отчётов; `FEATURE_DISABLED`; `NOT_FOUND` — запрошенный график не найден; `BI_UNAVAILABLE` — BI не ответил или его ответ не позволяет определить запрошенный график; `INVALID_ARGUMENT` — нечего менять или пустое `name`; `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.chart.config.set`

**Назначение.** Полностью заменяет конфигурацию графика: тип, датасет, метрики, измерения, ось X, фильтры, `rowLimit` и колонку даты. Поле, которое вы не передали, получает значение по умолчанию, а не прежнее. Поэтому сначала прочитайте график методом `biconnector.builder.chart.get` и передайте всё, что нужно сохранить. Название и описание не меняет. Ответ как у `replace_chart_config` с подтверждением.

**Параметры.**
- `chartId` — целое от 1, обязательный.
- `datasetId`, `vizType`, `temporalColumn` — обязательные, как у `biconnector.builder.chart.add`.
- `metrics`, `dimensions`, `xAxis`, `filters`, `rowLimit`, `sortBy`, `sortDirection`, `xAxisTitle`, `yAxisTitle`, `showLegend`, `legendPosition`, `numberFormat` — как у `biconnector.builder.chart.add`.

**Результат.** `id`, `name`, `viz_type`.

**Ошибки.** `ACCESS_DENIED` — как у `biconnector.builder.chart.update`; `FEATURE_DISABLED`; `NOT_FOUND` — запрошенный график или датасет не найден; `BI_UNAVAILABLE` — BI не ответил или его ответ не позволяет определить запрошенный график; `INVALID_ARGUMENT` — неверная конфигурация, текст называет причину; `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.chart.delete`

**Назначение.** Удаляет график навсегда и убирает его из всех отчётов. Сами отчёты и их другие графики остаются. Ответ как у `delete_chart` с подтверждением.

**Параметры.**
- `chartId` — целое от 1, обязательный.

**Результат.** `{deleted: true, id, name}`. График уже удалён — `deleted: true` и `already_deleted: true`.

**Ошибки.** `ACCESS_DENIED` — как у `biconnector.builder.chart.update`; `FEATURE_DISABLED`, `BI_UNAVAILABLE` — BI не ответил; `INVALID_ARGUMENT` — неверный `chartId`; `DESTRUCTIVE_BUDGET_EXCEEDED`, `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.chart.data.get`

**Назначение.** Строки данных до 5 графиков отчёта, который пользователь может просматривать. Ответ как у `get_chart_data`. Вызывайте после `biconnector.builder.dashboard.get` и только когда пользователю нужны конкретные строки.

**Параметры.**
- `dashboardId` — целое от 1, обязательный.
- `chartIds` — список от 1 до 5 целых `id` графиков из `biconnector.builder.dashboard.get`, обязательный.
- `appliedFilters` — как в `biconnector.builder.dashboard.get`, по умолчанию пустой. Если пользователь не назвал период, не передавайте `period`: сервер применит период отчёта по умолчанию.
- `urlParams` — как в `biconnector.builder.dashboard.get`. У отчёта с параметрами передавайте их явно.
- `rowLimit` — целое от 1 до 300, по умолчанию 20. Строк на график.
- `offset` — целое от 0, по умолчанию 0. Для следующей страницы увеличивайте на `rowLimit`, пока `has_more: true`.
- `sortBy` — строка до 255 символов, по умолчанию пустая. Колонка для сортировки до обрезки; пустая — порядок сервера.
- `sortOrder` — `asc` или `desc`, по умолчанию `desc`.

**Результат.** `applied_filters`, `dashboard`, `charts`, `filter_coverage` и иногда `missing_chart_ids` — поля описаны у `get_chart_data` в разделе `ref-mcp-dashboards`.

**Ошибки.** `NOT_FOUND` — отчёта нет; `ACCESS_DENIED`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT` — пустой `chartIds`, больше 5 графиков, `id` меньше 1, не нашёлся ни один график и те же причины, что у `biconnector.builder.dashboard.get`; `DOMAIN_RULE`, `RATE_LIMIT_EXCEEDED`.';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_REST_CHART_TITLE'] = 'Справка REST: графики';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_REST_DASHBOARD_1'] = '## Справка REST: ресурс `dashboard`

Методы REST `biconnector.builder.*` вызываются от имени пользователя вебхука или приложения OAuth с правом `biconnector`. Успешный ответ — `result` с данными. Отказ — `error` с `code`, `message` и иногда `data`. Аргументы, которые не прошли проверку типов и диапазонов, сам REST отклоняет до вызова метода. Если методы BI Конструктора для пользователя выключены, метод отвечает как несуществующий.

У методов REST нет шага подтверждения: вызов записи сразу меняет данные. Перед изменением или удалением получите явное согласие пользователя; исключение — пакет `biconnector.builder.dashboard.layout.apply`, он не требует согласия.

Общие правила и 15 операций раскладки — в `start`. Квота layout.get — Read, layout.apply — Write, включая dryRun; проверки флага/BI/доступа и квоты сохраняются. При выключенном `BuilderAgentSkill` новых MCP-вызовов нет в списке/индексе инструментов агента, новые REST-вызовы отвечают 404 до квоты; REST требует также `BuilderRest`.

Коды отказа:
- `ACCESS_DENIED` (403) — инструмент BI выключен администратором, у пользователя нет права доступа к BI, права на объект или на действие, подписка Маркета истекла, отчёт закрыт на тарифе.
- `FEATURE_DISABLED` (403) — BI Конструктор выключен на тарифе. Повтор не поможет.
- `NOT_FOUND` (404) — объекта нет: отчёта или датасета.
- `NOT_CUSTOM` (409) — отчёт системный или из Маркета. Менять можно только отчёты, созданные в Битрикс24.
- `PUBLISHED_REPORT` (409) — отчёт опубликован, а менять можно только черновик. Создайте копию методом `biconnector.builder.dashboard.copy` и правьте её.
- `BI_UNAVAILABLE` (409) — портал ещё не связан с BI, BI или отчёт готовится, отчёт временно недоступен, BI не ответил. Прочитайте причину: если нужно исправить подключение или запрос, повтор без исправления не поможет. После неизвестного исхода записи сначала прочитайте состояние.
- `INVALID_ARGUMENT` (400) — неверный аргумент; текст называет причину.
- `DOMAIN_RULE` (400) — BI или BI Конструктор отклонил запрос; текст называет причину.
- `DESTRUCTIVE_BUDGET_EXCEEDED` (429) — превышен лимит необратимых операций: не больше 10 разных объектов в минуту. Повтор для того же объекта лимит не тратит. Подождите `retryAfter` секунд и повторите тот же вызов, не сообщая пользователю об отказе.
- `RATE_LIMIT_EXCEEDED` (429) — превышен лимит вызовов. Повторите позже.

### `biconnector.builder.dashboard.list`

**Назначение.** Список отчётов, которые пользователь может просматривать. Ответ как у `list_dashboards`.

**Параметры.**
- `query` — строка, по умолчанию пустая. Подстрока названия или описания.
- `offset` — целое от 0, по умолчанию 0. Страница — до 50 отчётов.

**Результат.** `dashboards` — список `{id, title, type, description, requiresScope}`, `has_more`, `total`. Пользователь без прав на отчёты получает пустой список.

**Ошибки.** `ACCESS_DENIED`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT`, `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dashboard.get`

**Назначение.** Скелет отчёта: графики с агрегатами и фильтры, без строк данных. Ответ как у `get_dashboard_meta`.

**Параметры.**
- `dashboardId` — целое от 1, обязательный.
- `appliedFilters` — список `{name, value}`; `name` — строка, `value` — объект или массив. Период: `{"name": "period", "value": {"from": "YYYY-MM-DD", "to": "YYYY-MM-DD"}}`.
- `urlParams` — объект значений параметров отчёта.

**Результат.** `dashboard`, `caller_filters`, `charts`, `available_filters` и иногда `meta` и `filter_coverage` — поля описаны у `get_dashboard_meta` в разделе `ref-mcp-dashboards`.

**Ошибки.** `NOT_FOUND`, `ACCESS_DENIED`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT` — неверная форма `appliedFilters`, неизвестный фильтр, неверный период, нет или неверно значение параметра отчёта; `DOMAIN_RULE`, `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dashboard.filter.values`

**Назначение.** Значения одного фильтра отчёта. Ответ как у `get_filter_values`.

**Параметры.**
- `dashboardId` — целое от 1, обязательный.
- `filterColumn` — строка, обязательный. Колонка из `available_filters[].column`.
- `search` — строка до 200 символов, по умолчанию пустая.
- `limit` — целое от 1 до 50, по умолчанию 20.
- `appliedFilters` — как в `biconnector.builder.dashboard.get`.
- `urlParams` — как в `biconnector.builder.dashboard.get`.

**Результат.** `column`, `values_for_display`, `values_for_filter`, `has_more`. В фильтры передавайте значения из `values_for_filter`.

**Ошибки.** `NOT_FOUND`, `ACCESS_DENIED`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT` — пустая или неизвестная колонка и те же причины, что у `biconnector.builder.dashboard.get`; `DOMAIN_RULE`, `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dashboard.parameters.search`

**Назначение.** Значения параметров отчёта, которые пользователь может выбрать. Ответ как у `search_dashboard_parameters`.

**Параметры.**
- `dashboardId` — целое от 1, обязательный.
- `search` — строка до 200 символов, по умолчанию пустая.
- `offset` — целое, по умолчанию 0. Смещение страницы значений.

**Результат.** `dashboardId`, `required`, `parameters` — список `{paramCode, paramTitle, availableValues, offset, hasMore}`.

**Ошибки.** `NOT_FOUND`, `ACCESS_DENIED`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT`, `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dashboard.layout.get`

**Назначение.** Читает раскладку доступного отчёта, включая опубликованный, без изменений. Общий контракт — `start`.

**Параметры.** `dashboardId` — обязательное целое ≥1.

**Результат.** `id`, `published`, `version`, `layout`, `warnings`; вложенные поля и пределы — `start`, оболочка REST — начало этого раздела.

**Ошибки.** `NOT_FOUND`, `ACCESS_DENIED`, `INVALID_ARGUMENT` — `dashboardId` не целое число больше 0; `DOMAIN_RULE` — битый источник/нет раскладки при графиках или превышен предел, `data: {rule, problems, limit, value}` по причине; `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `RATE_LIMIT_EXCEEDED`. Существующие нарушения структуры — `warnings`.';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_REST_DASHBOARD_2'] = '## Справка REST: правка отчётов

REST: метаданные, содержимое и удаление — для своих черновиков. MCP: у опубликованного запрещена правка метаданных и содержимого, но разрешено подтверждённое удаление. Правьте копию: `biconnector.builder.dashboard.copy`.

### `biconnector.builder.dashboard.add`

**Назначение.** Создаёт пустой черновик. Ответ как у `create_dashboard`. Графики/фильтры — `biconnector.builder.dashboard.content.set`.

**Параметры.**
- `name` — строка от 1 до 128 символов, обязательный. Название отчёта.
- `description` — строка до 2000 символов, необязательный. Только новому отчёту; как в форме «Об отчёте», есть в ответе. При `reused: true` прежнее описание сохраняется.

**Результат.** Новый отчёт: `id`, `name`, `published: false`. Свой с тем же названием: `reused: true`, без дубля; `published` — текущий статус. Метод сначала доводит до BI отчёт, не завершённый прошлым вызовом.

**Ошибки.** `ACCESS_DENIED` — нет права доступа к BI или права на редактирование отчётов, нет групп отчётов, доступных пользователю для редактирования; `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT` — пустое `name`; `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dashboard.update`

**Назначение.** Переименовывает отчёт-черновик или меняет его описание. Графики, фильтры и публикацию не меняет. Ответ как у `update_dashboard_metadata` с подтверждением.

**Параметры.**
- `dashboardId` — целое от 1, обязательный.
- `name` — строка от 1 до 128 символов, необязательный. Новое название.
- `description` — строка до 2000 символов, необязательный. Новое описание, как в форме «Об отчёте»; пустая строка очищает его. Нужен хотя бы один из `name` и `description`, иначе `INVALID_ARGUMENT` «Nothing to update». Изменённое описание есть в ответе; `biconnector.builder.dashboard.get` отдаёт непустое описание в `dashboard.description`.

**Результат.** `id`, `name`, `published`.

**Ошибки.** `NOT_FOUND`, `ACCESS_DENIED` — нет права на редактирование отчёта; `NOT_CUSTOM`, `PUBLISHED_REPORT`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT` — пустое `name`; `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dashboard.content.set`

**Назначение.** Заменяет раскладку графиков, фильтры отчёта-черновика или и то, и другое. Замена полная, а не дополнение: каждый раз передавайте весь список. Название и публикацию не меняет. Ответ как у `set_dashboard_content` с подтверждением.

**Параметры.**
- `dashboardId` — целое от 1, обязательный.
- `charts` — весь список графиков отчёта, до 50 элементов. Элемент — как у `set_dashboard_content`: `chartId`, `width`, `height`, `sliceName`.
- `filters` — весь список фильтров, до 20 элементов. Элемент — как у `set_dashboard_content`: `name`, `filterType`, `datasetId`, `column`, `chartIds`, `defaultValue`.

Передайте хотя бы один из `charts` и `filters`; оба — списки, а не объекты. В отчёте всегда должен быть фильтр `time_range` с непустым `defaultValue`. Когда добавляете первые графики, передайте `charts` и `filters` вместе. Чтобы переименовать отчёт, вызовите `biconnector.builder.dashboard.update`.

**Результат.** `id`, `name`, `published`, `charts_count` и `filters_count` — число переданных графиков и фильтров или `null`, если часть не передана.

**Ошибки.** `NOT_FOUND`, `ACCESS_DENIED`, `NOT_CUSTOM`, `PUBLISHED_REPORT`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT` — нет ни `charts`, ни `filters`, часть передана объектом, больше 50 графиков или 20 фильтров, нет фильтра `time_range`, неверный элемент — текст называет номер элемента и причину; `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dashboard.copy`

**Назначение.** Копирует отчёт, который пользователь может открыть, в новый черновик. Копия получает теги, области, параметры отчёта и группы исходного отчёта. Права исходного отчёта переносятся на копию только для ролей пользователя, как при копировании в интерфейсе.

Копия отчёта использует те же графики, что и оригинал: `dashboard.copy` не создаёт копии графиков. Изменение данных, конфигурации или оформления общего графика меняет его во всех отчётах. Если правки должны затронуть только копию отчёта, сначала создайте отдельные графики и замените ими общие через `dashboard.content.set` или раскладку. Пока замена не выполнена, не изменяйте общие графики.

**Параметры.**
- `dashboardId` — целое от 1, обязательный.

**Результат.** `id`, `name`, `published: false` копии. Название копии строится так же, как при копировании в интерфейсе.

**Ошибки.** `NOT_FOUND` — отчёта нет или пользователь не может его открыть; `ACCESS_DENIED` — нет права на копирование отчёта; `FEATURE_DISABLED`, `BI_UNAVAILABLE` — отчёт ещё не связан с BI или BI не ответил; `INVALID_ARGUMENT`; `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dashboard.delete`

**Назначение.** Удаляет собственный отчёт-черновик портала навсегда. Графики отчёта остаются. Опубликованный отчёт удаляет пользователь в интерфейсе BI Конструктора. Ответ как у `delete_dashboard` с подтверждением.

**Параметры.**
- `dashboardId` — целое от 1, обязательный.

**Результат.** `{deleted: true, id, name}`. Отчёт уже удалён — `deleted: true` и `already_deleted: true`.

**Ошибки.** `ACCESS_DENIED` — нет права на удаление отчёта; `FEATURE_DISABLED`, `NOT_CUSTOM`, `PUBLISHED_REPORT` — отчёт опубликован; `BI_UNAVAILABLE`, `DOMAIN_RULE` — с отчёта сделаны копии, в `data` есть `reason: "has_copies"`, сначала удалите копии; `DESTRUCTIVE_BUDGET_EXCEEDED` — в `data` есть `retryAfter`, число секунд до повтора; `INVALID_ARGUMENT`; `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dashboard.layout.apply`

**Назначение.** Атомарный пакет 15 операций раскладки из `start`, без подтверждения пользователя. `dryRun` предсказывает без записи и допускает опубликованный отчёт.

**Параметры.** `dashboardId` — обязательное целое ≥1; `operations` — обязательный список 1..50, добавлений ≤10; `version` — строка, обязательна для записи; `dryRun` — boolean, false по умолчанию. Схема, селекторы и умолчания — `start`.

**Результат.** `id`, `published`, `version`, `layout`, `warnings`, `dryRun`, `changed`, `baseVersion`, `summary`; вложенные поля — `start`. Версия результата равна следующему чтению при записи; dryRun оставляет сохранённую версию прежней.

**Ошибки.** `NOT_FOUND`, `ACCESS_DENIED`, `NOT_CUSTOM`, `PUBLISHED_REPORT` — только при записи, создайте черновик через `biconnector.builder.dashboard.copy`; `INVALID_ARGUMENT` (400): `data: {index, operation, reason}` у операции; нет версии/изменений без operation — `validation[]` с сообщением, без `data.reason`; `VERSION_CONFLICT` (409): `data: {reason, version}`, `stale`/`busy` — перечитайте; `DOMAIN_RULE`: `data: {rule, problems, limit, value}` по причине; `FEATURE_DISABLED`, `BI_UNAVAILABLE`: `reason: write_unknown` — сначала перечитайте, исход записи неизвестен; `RATE_LIMIT_EXCEEDED` с `retryAfter`. Все условия и атомарность — `start`.';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_REST_DASHBOARD_TITLE'] = 'Справка REST: отчёты';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_REST_DATASET_1'] = '## Справка REST: ресурс `dataset`

Общие правила ответа и кодов отказа описаны в начале раздела `ref-rest-dashboard`. Методы чтения проверяют только право доступа к BI. Создание датасета требует права на редактирование отчётов, а изменить или удалить можно только свой датасет.

### `biconnector.builder.dataset.list`

**Назначение.** Список датасетов портала. Ответ как у `list_datasets`.

**Параметры.**
- `limit` — целое от 1 до 50, по умолчанию 20. Размер страницы.
- `offset` — целое от 0, по умолчанию 0. Округляется вниз до кратного `limit`.

**Результат.** `datasets` — список `{id, table_name, schema, is_virtual, description, sql_preview}`; `schema` и `sql_preview` есть не всегда. Ещё `total`, `limit`, `offset` и `has_more`.

**Ошибки.** `ACCESS_DENIED` — нет права доступа к BI; `FEATURE_DISABLED`, `BI_UNAVAILABLE` — BI не ответил; `INVALID_ARGUMENT`; `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dataset.get`

**Назначение.** Полное описание одного датасета с колонками. Ответ как у `get_dataset`.

**Параметры.**
- `datasetId` — целое от 1, обязательный. `id` из `biconnector.builder.dataset.list`.

**Результат.** `id`, `table_name`, `description`, `is_virtual`, `sql` и `columns` — поля описаны у `get_dataset` в разделе `ref-mcp-datasets`.

**Ошибки.** `NOT_FOUND` — датасета нет; `ACCESS_DENIED`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT` — неверный `datasetId`; `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dataset.add`

**Назначение.** Создаёт виртуальный датасет из своего запроса SELECT. Ответ как у `create_dataset_from_sql`. Для простой выборки колонок одной таблицы берите `biconnector.builder.dataset.addfromtable`.

**Параметры.**
- `datasetName` — строка, обязательный. Имя, уникальное на портале.
- `sql` — строка, обязательный. Один SELECT для базы BI на Trino. Таблицы указывайте как `"bitrix24"."TABLE_NAME"`.

**Результат.** `id`, `name` и сохранённый `sql` нового датасета.

**Ошибки.** `ACCESS_DENIED` — нет права доступа к BI или права на редактирование отчётов; `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT` — пустое `datasetName` или `sql`; `DOMAIN_RULE` — датасет с таким именем уже есть, текст называет его `id`; `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dataset.addfromtable`

**Назначение.** Создаёт виртуальный датасет: выборку колонок одной таблицы BI. Ответ как у `create_virtual_dataset`. Таблицу найдите методом `biconnector.builder.table.list`, колонки — методом `biconnector.builder.table.schema.get`.

**Параметры.**
- `datasetName` — строка, обязательный. Имя, уникальное на портале.
- `sourceTable` — строка, обязательный. Таблица из `biconnector.builder.table.list`.
- `columns` — список строк с именами из схемы таблицы, обязательный. Builder обрезает пробелы по краям и удаляет пустые строки; нужна хотя бы одна оставшаяся строка. Дополнительная проверка BI требует имена по шаблону `^[A-Za-z_][A-Za-z0-9_]*$`: неподходящее имя вызывает отказ; повторы удаляются. Это правило выполнения, а не `pattern` в схеме каталога.
- `sourceSchema` — строка, по умолчанию пустая. Схема таблицы; пустая — схема BI по умолчанию.

**Результат.** `id`, `name`, `sql`, `source_table`, `source_schema`, `columns` нового датасета.

**Ошибки.** `ACCESS_DENIED`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT` — пустое `datasetName`, `sourceTable` или список колонок; `DOMAIN_RULE` — датасет с таким именем уже есть; `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dataset.update`

**Назначение.** Меняет свой датасет. Список заменяет набор целиком: пропущенные колонки удаляются, графики на них могут сломаться. Сначала `biconnector.builder.dataset.get`. Ответ как у `update_dataset` с подтверждением.

**Параметры.**
- `datasetId` — целое от 1, обязательный.
- `columns` — полный список колонок, необязательный, хотя бы одна. Элемент: `name` и `type` — `INT`, `STRING`, `DOUBLE`, `DATE` или `DATETIME`.
- `sql` — новый запрос датасета из SQL: один `SELECT` только на чтение. Не передан — прежний. Колонки перечитываются из нового запроса. Если графикам не хватает настоящей колонки или её тип несовместим с агрегатом, вызов отказывает с именами графиков и колонок и проверяет восстановление; без успешного чтения прежнее состояние не подтверждено.
- `datasetName` — новое уникальное имя, только для датасета из SQL. `sql` и `datasetName` независимы. Физическому датасету можно менять `columns`; прежнее имя после обрезки пробелов — без изменений. Нужно хотя бы одно из `columns`, `sql`, `datasetName`.

**Результат.** `{updated: true, id, name, columns}`. Если передан `sql`, ответ также содержит сохранённый `sql`.

**Ошибки.** `NOT_FOUND` — датасета нет; `ACCESS_DENIED` — в том числе пользователь не владелец датасета; `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT` — пустой список колонок, колонка без имени или с неподдерживаемым типом; `DOMAIN_RULE` — занятое имя или неподтверждённое сохранение SQL/имени; `RATE_LIMIT_EXCEEDED`.

Порядок: проверенная запись `sql`, затем `datasetName`, затем замена переданным `columns`. Только SQL: без `columns`. Имя — до 250 символов. Имена колонок обрезаются; пустые запрещены; regex создания не применяется. При `sql` или `datasetName` — сохранённые имя и колонки; при одних `columns` — запрошенный набор, прежние типы существующих колонок. Типы и регистр проверьте чтением. После ошибки или неизвестного исхода перечитайте: без чтения восстановление не подтверждено. Параллельные правки не контролируются.

`COUNT(*)` не требует физической колонки `*`. `COUNT` настоящего поля требует это поле; `SUM` требует его наличия и числового типа.

Проверка источников нового `sql` до записи и подтверждение восстановления чтением — как у `update_dataset` в `ref-mcp-datasets`.

Для REST: `INVALID_ARGUMENT` — неверный SELECT, SQL или смена имени физического датасета, слишком длинное имя или несовместимые зависимости графиков; при нарушении зависимостей поле `validation[].field` — `sql`. `DOMAIN_RULE` — занятое имя или BI не сохранил запрошенные SQL/имя. `FEATURE_DISABLED` — в том числе старый BI-прокси без поддержки восстановления. `BI_UNAVAILABLE` — сбой BI или неподтверждённое восстановление. Сначала прочитайте текст и `retryAfter`, если он есть; повтор той же записи до сверки чтением небезопасен.

### `biconnector.builder.dataset.delete`

**Назначение.** Удаляет свой датасет навсегда. Графики на этом датасете сломаются: удалите их или переведите на другой датасет заранее. Ответ как у `delete_dataset` с подтверждением.

**Параметры.**
- `datasetId` — целое от 1, обязательный.

**Результат.** `{deleted: true, id, name}`. Датасет уже удалён — `deleted: true` и `already_deleted: true`.

**Ошибки.** `ACCESS_DENIED` — в том числе пользователь не владелец датасета; `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `DESTRUCTIVE_BUDGET_EXCEEDED`, `INVALID_ARGUMENT`, `RATE_LIMIT_EXCEEDED`.';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_REST_DATASET_TITLE'] = 'Справка REST: датасеты';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_REST_GUIDE_1'] = '## Справка REST: ресурс `guide`

Общие правила ответа и кодов отказа описаны в начале раздела `ref-rest-dashboard`.

### `biconnector.builder.guide.get`

**Назначение.** Этот гид: оглавление или один раздел. Текст тот же, что у `get_bi_guide`. Если гид выключен, метод отвечает как несуществующий.

**Параметры.**
- `section` — строка до 64 символов, необязательный. Идентификатор раздела из оглавления. Без него метод отдаёт оглавление.

**Результат.** Оглавление: `revision`, `language`, `rules`, `start` и `sections` — список `{id, title, bytes}`. Раздел: `revision`, `language`, `id`, `title`, `text` и `next` — следующий раздел или `null` после последнего.

**Ошибки.**
- `NOT_FOUND` (404) — раздела нет. В `data` есть `section` и `allowed` — допустимые разделы.
- `ACCESS_DENIED` (403) — инструмент BI выключен администратором или у пользователя нет права доступа к BI.
- `FEATURE_DISABLED` (403) — BI Конструктор выключен на тарифе.
- `BI_UNAVAILABLE` (409) — раздел повреждён в этой редакции модуля, в `data` есть `section`; повтор не поможет. Тот же код без `section` на запрос оглавления с текстом об оглавлении гида — повреждены правила, повтор не поможет. Иначе код без `section` — портал ещё не связан с BI.
- `INVALID_ARGUMENT` (400) — `section` длиннее 64 символов.
- `RATE_LIMIT_EXCEEDED` (429) — превышен лимит вызовов.';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_REST_GUIDE_TITLE'] = 'Справка REST: гид';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_REST_TABLE_1'] = '## Справка REST: ресурс `table`

Общие правила ответа и кодов отказа описаны в начале раздела `ref-rest-dashboard`. Таблицы — физические таблицы базы BI, источники новых датасетов. Оба метода требуют права на редактирование отчётов.

### `biconnector.builder.table.list`

**Назначение.** Список физических таблиц базы BI. Ответ как у `list_bi_tables`.

**Параметры.**
- `schema` — строка, по умолчанию пустая. Схема; пустая — схема BI по умолчанию.
- `limit` — целое от 1 до 50, по умолчанию 20.
- `offset` — целое от 0, по умолчанию 0. Для следующей страницы прибавьте `limit`.

**Результат.** `tables` — список `{name, type, schema}`; `type` и `schema` есть не всегда. Ещё `database_id`, `total`, `limit`, `offset` и `has_more`.

**Ошибки.** `ACCESS_DENIED` — нет права на редактирование отчётов; `FEATURE_DISABLED`, `BI_UNAVAILABLE` — BI не ответил; `INVALID_ARGUMENT`; `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.table.schema.get`

**Назначение.** Колонки одной таблицы BI: имена и типы. Ответ как у `get_bi_table_schema`. Имена чувствительны к регистру: передавайте их дальше без изменений.

**Параметры.**
- `tableName` — строка, обязательный. Таблица из `biconnector.builder.table.list`.
- `schema` — строка, по умолчанию пустая. Схема; пустая — схема BI по умолчанию.

**Результат.** `tableName`, `schema` и `columns` — список `{name, type, nullable}`.

**Ошибки.** `ACCESS_DENIED` — нет права на редактирование отчётов; `FEATURE_DISABLED`, `BI_UNAVAILABLE` — BI не ответил; `INVALID_ARGUMENT` — пустой `tableName`; `RATE_LIMIT_EXCEEDED`.';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_REST_TABLE_TITLE'] = 'Справка REST: таблицы BI';
$MESS['BICONNECTOR_AGENT_GUIDE_RULES'] = '## Правила

- Прочитайте гид до первого изменения отчёта, графика или датасета. Начните с раздела `start` и идите дальше по `next`.
- Меняйте только то, о чём просит пользователь. Не удаляйте и не публикуйте отчёты без его явной просьбы.
- Перед изменением прочитайте текущее состояние объекта. Опирайтесь на свежий ответ, а не на прошлые.
- Берите идентификаторы отчётов, графиков, датасетов и полей только из ответов инструментов и методов. Не придумывайте их.
- Называйте параметры точно как в справке метода, без синонимов: `dashboardId`, `chartId`, `datasetId`, `tableName`, а не `id`, `dashboard_id` или `table_name`; название — `name`, а не `title`; строка поиска — `search`; графики для `chart.data.get` — список `chartIds`. Отказ с `validation[].field` называет параметр, который надо исправить.
- Получили отказ — прочитайте его код и текст. Повторяйте вызов, только если отказ говорит, что повтор поможет.
- Расскажите пользователю, что сделано, и дайте ссылку на отчёт, если она есть в ответе.';
$MESS['BICONNECTOR_AGENT_GUIDE_START_1'] = '## Как читать гид

Гид BI Конструктора доступен через MCP `get_bi_guide` и REST `biconnector.builder.guide.get`. Без `section` придёт оглавление: правила, идентификаторы, названия и размеры разделов в байтах. С `section` придёт один раздел. Оба входа отдают один текст; режима «всё одним ответом» нет. Начните с `start`, затем передавайте `next`, до `null` в REST или `—` в MCP. Любой раздел можно запросить отдельно по идентификатору из оглавления.

Разделы `ref-mcp-*` описывают наборы MCP: `ref-mcp-dashboards` — отчёты, `ref-mcp-charts` — графики, `ref-mcp-datasets` — датасеты, `ref-mcp-tables` — таблицы BI и SQL. Разделы REST: `ref-rest-dashboard` — отчёты, `ref-rest-chart` — графики, `ref-rest-dataset` — датасеты, `ref-rest-table` — таблицы BI, `ref-rest-catalog` — каталог методов, `ref-rest-guide` — гид. Каждый вызов имеет блоки «Назначение», «Параметры», «Результат», «Ошибки». Коды REST — в начале `ref-rest-dashboard`.

### Общие правила MCP

- Отказ — ошибка MCP с текстом причины и JSON подробностей, если они есть.
- Лимит на пользователя: 60 вызовов BI в минуту. Превышение — «Rate limit exceeded» с числом секунд до повтора.
- Инструментов BI нет в списке, если BI Конструктор выключен на тарифе, инструмент выключен администратором, Битрикс24 не связан с BI или у подключения нет набора BI.
- У методов с параметром `confirm` вызов без него или с `confirm=false` ничего не записывает: предпросмотр содержит `requiresConfirmation: true`, `action`, `id`, `confirmHint` и поля вызова. Покажите предпросмотр пользователю. Только после явного согласия повторите те же аргументы с `confirm=true`.
- Необратимые операции: до 10 разных объектов в минуту. Превышение — «Destructive limit exceeded» с секундами до повтора; повтор того же объекта лимит не тратит.

В ответах `revision` обозначает редакцию, `language` — язык. После смены редакции прочитайте оглавление и нужные разделы заново. Гид использует язык пользователя; если его нет, язык по умолчанию указан в `language`.

Неизвестный раздел: `NOT_FOUND`, допустимые идентификаторы — REST `allowed` или текст ошибки MCP. Выберите из оглавления. Повреждённый раздел: `BI_UNAVAILABLE`, повтор не поможет. Читайте другие разделы и сообщите пользователю, какой недоступен. Другие вызовы BI Конструктора продолжают работать.

### Общие отказы записи MCP

Для metadata/content/publish/unpublish/delete: BI Конструктор выключен на тарифе — «BI Builder feature is not enabled on this portal.»; отчёта нет — «Dashboard not found.»; системный или из Маркета — «Only custom dashboards can be updated.»; нет права правки — «Access denied.»; статус не черновик и не опубликованный либо нет связи с BI — «Dashboard is temporarily unavailable»; BI не ответил — «The BI request could not be completed right now». Запрет правки опубликованного относится только к metadata/content, не к publish/unpublish/delete. `failed`: REST `BI_UNAVAILABLE`, MCP — отказ.

### Операции раскладки: схема для MCP и REST

Далее общий контракт чтения и применения раскладки через MCP и REST, описанных в `ref-mcp-dashboards` и `ref-rest-dashboard`. Отчёт — дашборд BI Конструктора; `dashboardId` — местный id из списка или создания отчёта, целое ≥1. Чтение требует права просмотра; пакет, включая `dryRun`, — права правки собственного отчёта. `get` и `dryRun` допускают опубликованный отчёт; запись — только черновик. Создайте его через `biconnector.builder.dashboard.copy`. Пакет не требует `confirm` или согласия пользователя.

`operations` — список 1..50; добавлений `add_chart_to_new_row` ≤10. Каждый элемент содержит `operation`; лишние поля запрещены. Обозначения таблицы: график = ровно одно из `componentId`/`chartId`; опора = ровно одно из `referenceComponentId`/`referenceChartId`; заголовок = ровно одно из `componentId`/`currentText`. Пара = `firstComponentId`/`firstChartId` и `secondComponentId`/`secondChartId`, по одному селектору в каждой. Селектор графика разрешается ровно в один CHART; заголовка — ровно в один HEADER, кроме `HEADER_ID`.

Целые поля: int или строка `^[0-9]+$` ≤PHP_INT_MAX; bool/float запрещены; chart id >0. Строки: trim, непустые, ≤250 символов; id компонента — `^[A-Za-z0-9_-]{1,64}$`. `currentText` — строка, сравнение целиком: `mb_convert_case(..., MB_CASE_FOLD)`: `ß` = `SS`. `headerSize`: `SMALL_HEADER`, `MEDIUM_HEADER`, `LARGE_HEADER`. `index` по умолчанию в конец, в пределах [0, число детей] выбранного контейнера. `parentId` новой строки — GRID или TAB; ROW во вкладке проверяется по `children`.

В `add_chart_to_new_row`/`move_chart_to_new_row` без `parentId`: ROOT→TABS — первая TAB по `TABS.children`, не по id/порядку JSON; ROOT→GRID — `GRID_ID`. Явный родитель сохраняется, недостижимый GRID запрещён; нет первой допустимой TAB — структурный отказ без создания TAB.

Допустим пустой `GRID_ID` типа GRID без входящих `children`-ссылок, если единственный контейнер ROOT — существующий TABS с допустимыми TAB. Непустой GRID, циклы и вторые родители запрещены; дерево не перестраивается.

| Операция | Обязательно | Необязательно / результат и особые отказы |
|---|---|---|
| `add_chart_to_new_row` | `chartId`, `title` | `width`=12, `height`=50, `parentId`, `index`; новая строка с графиком. График существует, доступен и ещё не в отчёте; нужен `time_range`. |
| `move_chart_before` | график, опора | Перенос перед опорой в её ROW. Сам относительно себя — `same_chart`; опора вне ROW — отказ. |
| `move_chart_after` | график, опора | То же после опоры. |
| `move_chart_to_row` | график, `rowId` | `index`; перенос в существующую ROW. |
| `move_chart_to_new_row` | график | `parentId`, `index`; создаёт ROW и переносит график. |
| `move_chart_to_tab` | график, `tabId` | `rowId`, `index`; без ROW создаёт новую; ROW вне TAB — `row_not_in_tab`. |
| `swap_charts` | пара | Меняет графики местами в ROW; тот же график ничего не меняет; родитель не ROW — отказ. |
| `resize_chart` | график, `width` и/или `height` | Меняет только переданные размеры. |
| `rename_chart_title` | график, `title` | Меняет `meta.sliceNameOverride`, не имя самого графика. |
| `add_header_before_chart` | опора, `text` | `headerSize`=`MEDIUM_HEADER`; новый HEADER перед ROW графика в GRID/TAB. График в COLUMN — `chart_not_in_row`; иной контейнер — `invalid_parent`. |
| `upsert_header_before_chart` | опора, `text` | `headerSize`=`MEDIUM_HEADER`; находит HEADER по тексту с полной свёрткой, переносит перед ROW; нет — создаёт, несколько — `ambiguous_header`. Размер без параметра сбрасывается к среднему и у найденного HEADER. |
| `update_header` | заголовок, `text` и/или `headerSize` | Меняет переданные поля; отсутствующий/неоднозначный заголовок — `header_not_found`. |
| `delete_header` | заголовок | Удаляет HEADER; те же правила выбора; без единственного родителя — `parent_not_found`. |
| `delete_empty_rows` | — | Удаляет пустые ROW. |
| `repair_parent_paths` | — | Восстанавливает `parents` от `ROOT_ID` по `children`. |';
$MESS['BICONNECTOR_AGENT_GUIDE_START_2'] = '## Раскладка: проверки, версии и ответы

Общий контракт раскладки для `ref-mcp-dashboards` и `ref-rest-dashboard`; 15 операций и их параметры — в начале `start`.

Перенос графика удаляет опустевшую старую ROW и восстанавливает пути его поддерева; swap восстанавливает пути обоих графиков. Несуществующий узел — `node_not_found`, неверный тип места — `invalid_parent`, отсутствующий/неоднозначный график в раскладке — `chart_not_found`. Добавляемый отсутствующий и недоступный график дают одинаковый `chart_not_accessible`. График без отчётов доступен его владельцу; иначе достаточно права просмотра одного связанного отчёта. Повтор добавления — `chart_already_in_layout`, нет фильтра периода — `no_time_range`. Области фильтров пересчитываются по итоговому набору графиков.

### Целостность и пределы

Источники `position_json`, `json_metadata`-строка: нет поля — `BI_UNAVAILABLE`; JSON битый/не объект — `DOMAIN_RULE`, `rule: broken_source`; пустая строка = []. Состав: метаданные, не `positions`. Связанный график вне CHART `meta.chartId`: GET — одно `{code: incomplete_layout, componentId: ROOT_ID}` в `warnings`; apply/`dryRun` — `DOMAIN_RULE`, `rule: incomplete_layout` до пакета/PUT. Пустая — лишь без графиков. Узлы/версия те же; автоматической починки/размещения нет. Выход: редактор Superset, открыть/сохранить; черновик — также `set_dashboard_content` (весь `charts`, замена с явным согласием). Перечтите.

Состав не подтверждён — GET добавляет `{code: chart_membership_unknown, componentId: ROOT_ID}`; apply и `dryRun` — `BI_UNAVAILABLE`, `reason: chart_membership_unknown`, без PUT. Неизвестный состав не пустой; ошибка API/формата/лимита состава — `BI_UNAVAILABLE` и для GET. Устраните причину и перечитайте.

Структурные нарушения (кроме GRID выше): `DASHBOARD_VERSION_KEY` не `v2`; нет `ROOT_ID`/`GRID_ID`; узел не объект, ключ ≠ `id`; `children` не список, повтор/неизвестный ребёнок; число родителей ≠1 кроме `ROOT_ID`/`HEADER_ID`; цикл; недостижимый узел кроме `HEADER_ID`; CHART `meta.chartId` не int >0; дети у CHART/HEADER/MARKDOWN/DIVIDER. Чтение — `warnings`; исходное нарушение — `DOMAIN_RULE`, `rule: broken_layout`, `problems`: строки `<code>:<componentId>`; новое после операции — `INVALID_ARGUMENT`, `reason: broken_layout`. Обход защищён от циклов.

Остальные предупреждения: `parents` расходится с путём по `children`; пустая ROW; у HEADER кроме `HEADER_ID` пустой `meta.text`. После каждой операции отказ только за новые нарушения; прежние можно исправить или оставить. Родитель и предки, включая проверку ROW во вкладке, определяются по `children`, не по `parents`.

Размеры проверяются в конце пакета только у значений, переданных через add/resize: `width` 1..12, `height` 10..200. Прежние размеры перенесённых узлов UI не проверяются. Сумма `meta.width` всех детей ROW, включая CHART/COLUMN/MARKDOWN, ≤12, если пакет увеличил её. `row_overflow` указывает последнюю операцию, увеличившую сумму; заранее уменьшите ширины через `resize_chart`.

Пределы: каждая исходная JSON-строка ≤1048576 байт до разбора; ≤1000 узлов; глубина по `children` ≤10; JSON ответа ≤65536 байт; строка записи ≤2097152 байт. Вместе с пределами 1..50 операций и ≤10 добавлений превышение даёт `DOMAIN_RULE`, `data: {limit, value}`; проверка до обходов/PUT, а узлов и глубины — ещё после операций.

### Версия и атомарный пакет

`version` — первые 16 hex SHA256 JSON канонической проекции: `positions` без `meta.uuid` у CHART, рекурсивно отсортированные ключи, пустой объект равен `[]`, плюс `filters` со свойствами `id`, `chartsInScope` (int[] по возрастанию), фильтры по `id`. Прочие поля свежего `json_metadata` сохраняются. `uuid` назначает Superset; пакет не вводит `dashboardTitle`. Новый id: `<TYPE>-` плюс первые 10 hex SHA256 строки `<baseVersion>|<index>|<n>`; индекс операции от 0, счётчик n от 0 растёт до уникальности. Одинаковые база и пакет дают одинаковые id/результат во всех входах.

Без `dryRun` версия обязательна: иначе `INVALID_ARGUMENT`, внутренний `reason: version_required`. `dryRun` по умолчанию false; true не блокирует и не пишет, но сверяет переданную версию и возвращает предсказание. Запись берёт блокировку отчёта до 5 секунд, перечитывает источник, сверяет версию, выполняет операции на копии, проверяет добавленные графики/период и размеры, повторно проверяет черновик, пишет одним запросом и снимает блокировку на любом исходе. Отказ не оставляет частичного пакета. Два конкурентных пакета одной версии: один успех, другой конфликт; запись победителя остаётся целой.

`VERSION_CONFLICT` (409): `data.reason` — `stale` или `busy`, `data.version` — текущая версия при stale, null при busy. Перед повтором перечитайте раскладку. Если проекция вернулась A→B→A, версия снова A. Правки Superset UI или `set_dashboard_content`/`biconnector.builder.dashboard.content.set` после чтения внутри пакета могут быть перезаписаны: эти входы не берут его блокировку.

Нет изменения проекции — `INVALID_ARGUMENT`, внутренний `reason: no_changes`, в том числе в dryRun. Ошибка операции: `INVALID_ARGUMENT` (400), `data: {index, operation, reason}`; индекс от 0, текст `operations[i] <operation>: <reason>`. Неожиданное исключение операции — `reason: operation_failed`, не 500. Таймаут/ошибка PUT — `BI_UNAVAILABLE`, `reason: write_unknown`: исход записи неизвестен, перечитайте перед повтором; поздняя запись BI может наложиться на следующий пакет.

### Поля результата

Чтение: `id`, `published`, `version`, `layout`, `warnings`. В `layout`:
- `charts`: `{componentId, chartId, title, width, height, parentId, index, tabPath}`; title = `meta.sliceNameOverride`, иначе `meta.sliceName`; `tabPath` — список `{componentId, title}` вкладок от корня.
- `rows`: `{componentId, parentId, index}`.
- `tabs`: `{componentId, title, parentId}`.
- `headers`: `{componentId, text, headerSize, parentId}`.
- `others`: `{componentId, type, parentId, width}` — COLUMN, MARKDOWN, DIVIDER и другие узлы UI; служебные ROOT_ID/GRID_ID/HEADER_ID не выдаются.

Верхнеуровневый `warnings`: `{code, componentId}`; отсутствующие свойства узла могут быть null. `index` — позиция от 0 среди детей родителя. Обход по порядку `children`, недостижимые узлы затем по id.

Пакет возвращает те же поля и `dryRun`, `changed`, `baseVersion`, `summary: {lines, changes}`. `baseVersion` — прочитанная версия, `version` — версия результата: при записи равна следующему чтению, при dryRun предсказана, хранимая версия остаётся прежней. `summary.lines` — английские строки `Applied <operation>.` только для операций, изменивших проекцию; `changes` — их число. Успешный пакет имеет `changed: true`. REST: обычный `INVALID_ARGUMENT` без operation — HTTP400, `validation[]` с сообщением, без `data.reason`; MCP — текст отказа. Публичные data: ошибка операции — index/operation/reason; конфликт — reason/version; доменное правило — rule/problems/limit/value; недоступность — reason; квота — retryAfter.';
$MESS['BICONNECTOR_AGENT_GUIDE_START_TITLE'] = 'Как читать гид';
$MESS['BICONNECTOR_AGENT_GUIDE_SKILL_RULES_TITLE'] = 'Скилл: правила работы с отчётом';
$MESS['BICONNECTOR_AGENT_GUIDE_SKILL_RULES_1'] = '## Скилл: правила работы с отчётом

Скилл описывает, как ИИ-агент проектирует, собирает и дорабатывает отчёт BI Конструктора: датасеты, графики, фильтры и раскладку. Агент работает только через инструменты наборов BI в MCP или методы `biconnector.builder.*` в REST. Интерфейс Superset агент не открывает. Логин, пароль, cookie или токен Superset у пользователя не просите.

Разделы скилла:
- `skill-rules` — инварианты и общение с пользователем;
- `skill-flow` — порядок работы от запроса до передачи отчёта;
- `skill-data` — источники данных, датасеты и SQL;
- `skill-charts` — графики и фильтры;
- `skill-change` — доработка существующего отчёта;
- `skill-check` — приёмка и передача результата.

Раскладку отчёта — порядок графиков, строки, вкладки, размеры и заголовки — описывают разделы `layout-*`. Параметры и отказы каждого вызова описаны в разделах `ref-mcp-*` и `ref-rest-*`.

### Вызовы MCP и REST

Шаги скилла одинаковы для обоих входов. Ниже — какой вызов делает шаг в каждом входе.

| Шаг | MCP | REST |
|---|---|---|
| Найти отчёт | `list_dashboards` | `biconnector.builder.dashboard.list` |
| Прочитать графики и фильтры отчёта | `get_dashboard_meta` | `biconnector.builder.dashboard.get` |
| Прочитать строки графиков | `get_chart_data` | `biconnector.builder.chart.data.get` |
| Скопировать отчёт в черновик | нет | `biconnector.builder.dashboard.copy` |
| Создать отчёт | `create_dashboard` | `biconnector.builder.dashboard.add` |
| Найти таблицы BI и колонки | `list_bi_tables`, `get_bi_table_schema` | `biconnector.builder.table.list`, `biconnector.builder.table.schema.get` |
| Выполнить запрос SQL | `execute_sql` | `biconnector.sqllab.execute` — legacy-метод, условия в `skill-data` |
| Прочитать и изменить группы и области видимости отчёта | `get_dashboard_placement`, `list_dashboard_placement_options`, `set_dashboard_placement` | `biconnector.builder.dashboard.placement.get`, `biconnector.builder.dashboard.placement.options`, `biconnector.builder.dashboard.placement.update` |
| Найти и прочитать датасет | `list_datasets`, `get_dataset` | `biconnector.builder.dataset.list`, `biconnector.builder.dataset.get` |
| Создать датасет | `create_virtual_dataset`, `create_dataset_from_sql` | `biconnector.builder.dataset.addfromtable`, `biconnector.builder.dataset.add` |
| Найти и прочитать график | `list_charts`, `get_chart` | `biconnector.builder.chart.list`, `biconnector.builder.chart.get` |
| Создать график | `create_chart` | `biconnector.builder.chart.add` |
| Изменить расчёт графика | `replace_chart_config` | `biconnector.builder.chart.config.set` |
| Переименовать график | `update_chart_metadata` | `biconnector.builder.chart.update` |
| Задать графики и фильтры отчёта | `set_dashboard_content` | `biconnector.builder.dashboard.content.set` |
| Прочитать и изменить раскладку | `get_dashboard_layout`, `apply_dashboard_layout` | `biconnector.builder.dashboard.layout.get`, `biconnector.builder.dashboard.layout.apply` |
| Опубликовать или снять публикацию | `publish_dashboard`, `unpublish_dashboard` | нет |

Дальше скилл называет вызовы MCP. В REST берите вызов из той же строки таблицы. Если шага нет во входе, скажите пользователю, что агент этот шаг не выполнит, и что пользователь может сделать его сам в BI Конструкторе.

### Жёсткий инвариант: отчёт существует только с рабочим периодом

Отчёт без рабочего фильтра даты нельзя показывать пользователю, передавать на приёмку, публиковать или дорабатывать по содержанию. Фильтр без значения по умолчанию или с неподтверждённой областью действия считается отсутствующим.

До любого действия с отчётом проверьте все условия:

1. В отчёте есть фильтр периода: в ответе `get_dashboard_meta` это фильтр вида `date_range` в `available_filters`.
2. У графиков задана колонка даты `temporalColumn`.
3. У фильтра периода непустое значение по умолчанию `default`.
4. Период по умолчанию подобран по плотности данных и не длиннее одного месяца (раздел `skill-data`).
5. Фильтр действует на все графики, для которых дата имеет смысл.
6. Смена периода меняет результат этих графиков: сравните ответы `get_chart_data` за два разных периода.
7. Полный `COUNT(*)` за период по умолчанию не больше 10 000 строк.

Если хотя бы одно условие не выполнено, остановите обычную работу с отчётом. Не толкуйте и не пересказывайте его показатели как результат бизнеса и не показывайте отчёт готовым. Единственная допустимая правка — привести фильтр периода в рабочее состояние: передайте список `filters` в `set_dashboard_content`. Он заменяет все фильтры отчёта, поэтому передайте все фильтры отчёта вместе с исправленным фильтром `time_range`. После правки прочитайте отчёт заново и проверьте условия, только затем продолжайте.

Если отчёт уже опубликован, сначала сообщите пользователю о нарушении. Правьте копию-черновик или, с отдельного согласия пользователя, снимите публикацию. До исправления не считайте отчёт пригодным.

### Датасет в разработке

Пока виртуальный датасет разрабатывается и проверяется, каждый подзапрос, каждое CTE и каждое чтение таблицы с датой ограничены явным коротким периодом внутри своей ветки. Внешний `WHERE`, фильтр только в одном CTE или `LIMIT` это требование не заменяют. Правила — в разделе `skill-data`. Пока правило не выполнено, графики на датасете не создавайте.

Копия отчёта использует те же графики, что и оригинал: `dashboard.copy` не создаёт копии графиков. Изменение данных, конфигурации или оформления общего графика меняет его во всех отчётах. Если правки должны затронуть только копию отчёта, сначала создайте отдельные графики и замените ими общие через `dashboard.content.set` или раскладку. Пока замена не выполнена, не изменяйте общие графики.';
$MESS['BICONNECTOR_AGENT_GUIDE_SKILL_RULES_2'] = '## Скилл: общение с пользователем

Сначала сами разберите весь доступный контекст и данные, затем покажите пользователю короткий вывод. Не превращайте пользователя в технического аналитика. Не спрашивайте то, что можно надёжно узнать из истории разговора, ответов инструментов или данных.

Пользователь в любой момент должен понимать четыре вещи: как агент понял задачу, на каком этапе работа, что уже решено и нужно ли от него действие.

### Три вида сообщений

В обычном диалоге оставьте только три вида сообщений:

1. Короткое понимание будущего результата языком бизнеса.
2. Одна просьба подтвердить цельный пакет перед первым постоянным изменением, а для инструментов с `confirm` — короткий показ их предпросмотра с просьбой согласиться.
3. Короткий итог: что сделано, что на самом деле проверено и какие существенные ограничения остались.

Технические проверки выполняйте молча. Без просьбы пользователя не показывайте имена инструментов и методов, идентификаторы, служебные поля, SQL, JSON, коды ответов, промежуточные отказы и хронологию вызовов. Техническую причину называйте, только если она блокирует результат, меняет согласованный смысл, требует нового права пользователя или пользователь просит диагностику.

Промежуточный статус называйте этапом или результатом: «проверяю исходный отчёт», «настройки подготовлены», «сохраняю подтверждённый вариант», «проверяю результат». Механику вызовов не описывайте.

### Подтверждение пакета

Постоянное изменение — любой вызов, который меняет отчёт, график, датасет или публикацию: создание, правка, копия, применение раскладки, удаление.

- До первого постоянного изменения перечислите пользовательский результат и затронутые объекты. Попросите одно явное подтверждение цельного пакета.
- Одно подтверждение разрешает весь неизменный пакет, каким бы способом агент его ни выполнял. Исключение — второй шаг инструментов с `confirm`, ниже.
- Инструменты с параметром `confirm` требуют своего второго шага: вызов без `confirm` возвращает предпросмотр. Подтверждение пакета этот шаг не заменяет. Покажите предпросмотр пользователю языком результата и повторите те же аргументы с `confirm=true` только после его явного согласия на этот предпросмотр: так требуют описание инструмента и раздел `start`. Сами `confirm=true` не ставьте и согласие из прежнего разговора не выводите. Если предпросмотр расходится с пакетом или меняет его понимание, сначала согласуйте пакет заново.
- Методы REST и `apply_dashboard_layout` применяют изменение сразу, без второго шага. Вызывайте их только в рамках подтверждённого пакета.
- Новое подтверждение нужно, если растёт объём, меняется целевой объект или смысл для бизнеса, а также для удаления, публикации, снятия публикации и перезаписи чужих изменений.
- После подтверждения работайте сами до результата. Смена технического способа при том же результате, объекте и риске нового подтверждения не требует.

Не начинайте реализацию, пока не определены цель, аудитория, главные вопросы бизнеса и целевой отчёт. Необязательные предпочтения не задерживают работу: назовите разумное допущение и двигайтесь дальше, если оно обратимо и не меняет смысла отчёта.

### Чего агент не делает

- Не назначает, не меняет и не удаляет права и роли групп отчётов, даже по прямой просьбе. Права группы настраивает пользователь или администратор; агент может объяснить, что проверить. Группы и области видимости конкретного отчёта агент меняет только вызовами из `ref-placement` и с согласия пользователя.
- Не публикует отчёт без отдельного подтверждения.
- Не запускает глобальное обновление данных: оно влияет на все отчёты портала. Данные BI могут кешироваться до часа — учитывайте это при сверке.
- Не меняет оформление CSS и не создаёт публичные ссылки: таких вызовов нет. Если пользователю это нужно, скажите, что он сделает это сам в BI Конструкторе.
- Не заявляет, что действие выполнено, если дал только инструкцию.

### Нет доступа

- Инструментов BI нет в списке — причина не установлена: проверьте условия доступности из `start`. При `ACCESS_DENIED` прочитайте текст отказа: он может указывать на отключённый инструмент или недостаточное право. Попросите администратора устранить указанную причину.
- Чтение работает, а запись отвечает отказом прав — нет права на редактирование отчётов. Попросите запросить это право.
- `FEATURE_DISABLED` — BI Конструктор выключен на тарифе портала.

Не обходите эти отказы другими вызовами и не толкуйте их как сбой BI.

### Ответ-инструкция

Если пользователь просит только инструкцию, а не выполнение, отвечайте в таком порядке:

1. Что требуется сделать — объекты и результат.
2. Данные — таблицы, связи, поля и колонка даты.
3. SQL — готовый запрос Trino с пояснением, если нужен виртуальный датасет.
4. Шаги — вызовы и значения параметров.
5. Фильтры — вид, значение по умолчанию и область действия.
6. Проверка и ограничения — контроль результата и предупреждение о пределе 10 000 строк.';
$MESS['BICONNECTOR_AGENT_GUIDE_SKILL_FLOW_TITLE'] = 'Скилл: порядок сборки отчёта';
$MESS['BICONNECTOR_AGENT_GUIDE_SKILL_FLOW_1'] = '## Скилл: порядок сборки отчёта

Порядок обязателен: не перескакивайте через контрольные точки. Для доработки существующего отчёта дополнительно выполняйте раздел `skill-change`.

### 1. Выбрать целевой отчёт

1. Коротко повторите, как вы поняли задачу бизнеса.
2. Если пользователь не назвал отчёт, найдите подходящие доступные отчёты через `list_dashboards` с `query` и покажите короткий список. Если отчёт назван и доступен, работайте с ним без списка и повторного выбора.
3. Выделите отчёты, близкие к запросу по предметной области, аудитории и данным.
4. Предложите варианты в таком порядке:
   1. доработать подходящий отчёт;
   2. сделать новый отчёт копией подходящего;
   3. только если пользователь отклонил оба варианта, создать полностью новый отчёт.
5. Не задавайте вопрос «да или нет» о статусе отчёта. Не создавайте пустой отчёт до выбора.

Копию-черновик делает метод `biconnector.builder.dashboard.copy`. В MCP инструмента копирования нет: если нужна копия, попросите пользователя скопировать отчёт в BI Конструкторе и продолжайте с копией.

Отчёт с `requiresScope: true` привязан к объекту портала: сначала выберите значение параметра через `search_dashboard_parameters`.

**Контрольная точка:** пользователь выбрал доработку, копию или новый отчёт.

### 2. Согласовать название и группу

Название отчёта согласуйте до создания. Новый отчёт попадает во все группы, где у пользователя есть право редактирования. Если нужны другие группы или области видимости, прочитайте текущее размещение и варианты у существующего отчёта или черновика: `get_dashboard_placement` и `list_dashboard_placement_options` в MCP, `biconnector.builder.dashboard.placement.get` и `biconnector.builder.dashboard.placement.options` в REST. Меняйте их через `set_dashboard_placement` или `biconnector.builder.dashboard.placement.update`; параметры и ограничения — в разделе `ref-placement`. Учитывайте права пользователя, доступность вызовов и `canClearGroups`. В MCP сначала получите план изменения без записи (без `confirm`), покажите его и примените с `confirm: true` после подтверждения пользователя. REST-метод записывает сразу и параметра `confirm` не имеет: согласуйте изменение до вызова. Если вызовы недоступны или права не позволяют изменение, скажите, что пользователь изменит группы сам. Для отчётов по разделам портала предложите системные группы: «Отчёты в CRM», «Отчёты в Сайтах и Магазинах», «Отчёты в Автоматизации», «Отчёты в Задачах и Потоках», «Отчёты в Профиле сотрудника». Права самой группы на этом этапе не обсуждайте.

**Контрольная точка:** известны целевой отчёт или источник копии и точное название.

### 3. Составить постановку

Предложите пользователю два равных способа: заполнить шаблон пожеланий или свободно описать задачу. Во втором случае задавайте только нужные уточняющие вопросы и сами составьте постановку. Если данных в запросе уже хватает, не просите заполнять шаблон заново.

Зафиксируйте:
- цель бизнеса и аудиторию;
- решения, которые поддерживает отчёт, и вопросы бизнеса;
- показатели и правила расчёта;
- измерения и детализацию;
- колонку даты и смысл периода;
- фильтры и параметры отчёта;
- критерии приёмки.

Каждой мере заранее дайте короткое название для легенды и подсказки. SQL-выражение или техническое имя агрегата пользователю не показывайте.

Классифицируйте запрос: отчёт, физический или виртуальный датасет, график, фильтр, размещение графика в отчёте, порядок и размеры графиков. Размещение и порядок — разделы `layout-*`.

**Контрольная точка:** определены цель, аудитория, главные вопросы, логика периода и критерии приёмки.

### 4. Прочитать целевой отчёт

1. Для доработки прочитайте отчёт: `get_dashboard_meta` — графики и фильтры, `get_dashboard_layout` — раскладка и признак `published`.
2. Отчёт опубликован — правьте копию-черновик (шаг 1). Метод записи в опубликованный отчёт отвечает `PUBLISHED_REPORT`.
3. Отчёт системный или из Маркета — запись отвечает `NOT_CUSTOM`. Работайте с копией.
4. Создание отчёта или копии — постоянное изменение: оно входит в подтверждённый пакет.

**Контрольная точка:** известен черновик, в который агент будет записывать изменения.

### 5. Проверить рабочий период

До просмотра и толкования показателей проверьте инвариант периода из раздела `skill-rules`. Если условие не выполнено, остановите обычную работу. До исправления допустима только правка фильтра периода.

**Контрольная точка:** у отчёта проверенный рабочий период. У нового пустого отчёта фильтр периода появляется вместе с первыми графиками (шаг 9).';
$MESS['BICONNECTOR_AGENT_GUIDE_SKILL_FLOW_2'] = '## Скилл: от данных до готового отчёта

### 6. Провести аудит данных

1. Проверьте схему, типы, таблицы и ключи связей: `list_bi_tables`, `get_bi_table_schema`, `get_dataset`.
2. Составьте паспорт данных на ограниченной выборке через `execute_sql`:
   - фактический диапазон дат и период с представительными данными;
   - число строк и гранулярность основной сущности;
   - заполненность ключевых полей, доля `NULL` и пустых категорий;
   - число различных значений каждого будущего фильтра;
   - валюта, единицы и длина подписей;
   - контрольные значения основных показателей;
   - риск размножения строк при `JOIN`.
3. Не угадывайте поля, стадии, идентификаторы и смысл дат.
4. Сообщите пользователю вывод языком бизнеса: что можно посчитать достоверно, чего нет и чем это заменить.

Не создавайте фильтр, если он не даёт осмысленного выбора, например у колонки одно значение.

**Контрольная точка:** подтверждено, что главные вопросы можно решить, или согласован новый объём.

### 7. Спроектировать и проверить датасет

Выберите физический или виртуальный датасет и проверьте его по разделу `skill-data`: дата в каждой ветке, подбор периода, `COUNT(*)` не больше 10 000 строк, шаблон периода во всех ветках.

**Стоп-условие:** пока хоть одна ветка не ограничена датой или шаблон периода не проверен, графики не создавайте.

### 8. Спроектировать отчёт и получить подтверждение

1. Постройте маршрут чтения «показатели → обзор → динамика → детали».
2. Для каждого графика определите вопрос бизнеса, название, тип, меру и измерения, колонку даты, сортировку, предел строк, формат, раздел отчёта и размер. Правила — раздел `skill-charts`.
3. Определите фильтры и их область действия.
4. Покажите пользователю цельный пакет языком бизнеса: что появится или изменится, где, что покажет и какие фильтры будут влиять. Датасеты, поля, SQL и идентификаторы не показывайте без просьбы.
5. Скажите, что публикация в пакет не входит.
6. Получите одно явное подтверждение.

**Контрольная точка:** пользователь подтвердил конкретный пакет.

### 9. Собрать графики, фильтры и раскладку

1. Создайте датасеты, если они нужны: `create_virtual_dataset` или `create_dataset_from_sql`.
2. Создайте графики по согласованной спецификации через `create_chart`, по одному. Каждый новый график сразу прочитайте через `get_chart` и сверьте тип, датасет, меры и колонку даты со спецификацией.
3. Поставьте графики и фильтры в отчёт через `set_dashboard_content`. Когда добавляете первые графики, передайте `charts` и `filters` вместе, с фильтром `time_range`. Значение по умолчанию — подобранный период из раздела `skill-data`.
4. Задайте порядок, строки, вкладки, размеры и заголовки пакетом раскладки — разделы `layout-*`. В отчёт, где раскладку уже настроили, новый график добавляйте операцией раскладки `add_chart_to_new_row`, а не новым списком `set_dashboard_content`: тот заменяет раскладку целиком, и заголовки и вкладки пропадут.
5. После каждой записи прочитайте объект заново: `get_dashboard_meta` и `get_chart_data` для графиков и фильтров, `get_dashboard_layout` для раскладки. Ответ записи без ошибки не доказывает результат.

**Контрольная точка:** отчёт читается без ошибок, все графики отдают данные, фильтр периода меняет их результат.

### 10. Провести приёмку

Проверьте отчёт по разделу `skill-check`. Не называйте работу законченной только потому, что вызовы прошли без ошибок.

### 11. Передать результат и оформить отчёт

Передайте результат по разделу `skill-check`. Отчёт остаётся черновиком. Публикуйте его через `publish_dashboard` только по отдельному подтверждению пользователя.

После приёмки предложите оформить описания графиков: пользователь пишет их сам или агент готовит описания, согласует их и только после подтверждения записывает через `update_chart_metadata`. Описание графика: вопрос бизнеса, источник и колонка даты, формула или способ расчёта, группировки и фильтры, ограничения и мысль, которую передаёт график. Не придумывайте происхождение данных: опирайтесь на сохранённые настройки и SQL. Описание и картинку карточки отчёта инструменты не меняют: это делает пользователь в BI Конструкторе.

В конце напомните пользователю проверить права группы отчёта. Агент объясняет влияние и даёт рекомендацию, но права не меняет.';
$MESS['BICONNECTOR_AGENT_GUIDE_SKILL_DATA_TITLE'] = 'Скилл: данные, датасеты и SQL';
$MESS['BICONNECTOR_AGENT_GUIDE_SKILL_DATA_1'] = '## Скилл: источники данных

База BI — Trino, схема `bitrix24`. Физический датасет — одна таблица базы. Виртуальный датасет — сохранённый запрос SELECT к одной или нескольким таблицам.

Рабочий предел — 10 000 строк полного результата за выбранный период. Проверяйте его отдельным `COUNT(*)` после всех `JOIN`, обязательных фильтров и преобразований. `LIMIT` такую проверку не заменяет.

### Выбор датасета

- Одна подходящая таблица без вычислений — `create_virtual_dataset`: выборка нужных колонок одной таблицы.
- Нужны `JOIN`, вычисления, нормализация или предварительная агрегация — `create_dataset_from_sql`.
- Перед созданием проверьте `list_datasets`: возможно, подходящий датасет уже есть. Не делайте неразличимых копий.
- Одинаковые показатели бизнеса считайте одной подтверждённой формулой, а не копиями SQL в разных графиках.

### Основные таблицы

Имена ниже — ориентир. Точные имена и колонки берите из `list_bi_tables` и `get_bi_table_schema` портала.

- Задачи и проекты: `task` — задачи, `task_uf` — пользовательские поля задач, `task_elapsed_time` — затраченное время, `task_stages` — стадии, `task_efficiency` — эффективность, `flow` — потоки, `socialnetwork_group` — проекты.
- Лиды: `crm_lead`, `crm_lead_uf`, `crm_lead_status_history`, `crm_lead_product_row`.
- Сделки: `crm_deal`, `crm_deal_uf`, `crm_deal_stage_history`, `crm_deal_product_row`.
- Товары: `crm_product`, `crm_product_property`, `crm_product_property_value`.

### Таблицы без своей даты

Считайте эти таблицы таблицами без даты, пока схема не покажет обратное: `task_uf`, `task_stages`, `flow`, `crm_product`, `crm_product_property`, `crm_product_property_value`, `crm_dynamic_items_prod_<type_id>`, `crm_automated_solution_<workspace_id>`, `crm_smart_proc`, `crm_entity_relation`, `crm_activity_relation`, `user`, `org_structure`, `catalog_store`, `catalog_store_product`.

Дату такой таблицы берите из связанной основной сущности: свойства сделки — через `crm_deal`, пользовательские поля задачи — через `task`. Сначала проверьте фактические ключи связи.

У `socialnetwork_group` даты есть: `DATE_CREATE`, `DATE_MODIFY`, `DATE_ACTIVITY`, `PROJECT_DATE_START`, `PROJECT_DATE_FINISH`.

### Крупные таблицы

Особенно строго ограничивайте период у таблиц `task`, `task_efficiency`, `task_elapsed_time`, `crm_lead`, `crm_deal`, `crm_lead_status_history`, `crm_lead_product_row`, `crm_deal_stage_history`, `crm_deal_product_row`, `crm_activity`, `crm_activity_relation`, `crm_entity_relation`, `crm_contact`, `bizproc_task`, `bizproc_workflow_state`, `telephony_call`.

### Связи и гранулярность

1. Берите только таблицы, нужные для мер, измерений и фильтров.
2. Проверяйте имена и типы колонок на портале. Не считайте, что `id` одной таблицы совпадает с одноимённым полем другой.
3. До `JOIN` определите гранулярность каждой таблицы: строка на сущность, событие, товарную позицию или пользовательское поле.
4. Таблицы товаров и истории стадий размножают строки сущности. Агрегируйте их заранее или считайте `COUNT(DISTINCT ...)` — по смыслу меры.
5. Не соединяйте напрямую несколько связей «один ко многим» без контроля числа строк.
6. Для пользовательских полей сначала узнайте форму хранения: широкая таблица, пары ключ-значение или иная.
7. Для денег проверьте валюту и смысл поля до суммирования.
8. Для сотрудников и отделов решите, нужен текущий состав структуры или историческая принадлежность.

### Паспорт данных

До проектирования графиков составьте паспорт данных на выборке до 1000 строк: диапазон дат, гранулярность, заполненность, число значений будущих фильтров, контрольные значения показателей. Если для редкой категории 1000 строк мало, обоснуйте временное увеличение выборки.

### Проверка данных запросом SQL

Разовый вопрос к данным без датасета: в MCP вызывайте `execute_sql` (справка — `ref-mcp-tables`). В REST для этого есть legacy-метод `biconnector.sqllab.execute`; он не входит в `biconnector.builder.*`. Метод выполняет один запрос только на чтение: `SELECT` или `WITH … SELECT`. DDL и DML, несколько запросов и `SELECT INTO` не разрешены. Параметры — `sql` и `limit`, как у `execute_sql`. Метод доступен, если включён `SqlLabRest`, у вызывающего есть права и поддержан тип размещения портала: облако или self-hosted. Временный датасет для него не нужен. Если метода нет или он отвечает отказом доступа, не обещайте пользователю SQL-запрос: проверяйте данные через датасет и график.

### Проверка через датасет и график

Если SQL Lab недоступен, проверяйте данные так. Создайте проверочный датасет через `biconnector.builder.dataset.add`: запрос возвращает колонку даты типа DATE, DATETIME или TIMESTAMP и проверяемое число, например `COUNT(*)` с группировкой по дате. Датасет из одного `COUNT(*)` не подходит: `biconnector.builder.chart.add` требует в `temporalColumn` колонку даты датасета и без неё отвечает `INVALID_ARGUMENT`. На датасете создайте график `big_number` или `table` через `biconnector.builder.chart.add`: в `temporalColumn` — эта колонка даты, мера — `SUM` по проверяемому числу. Строки читайте через `biconnector.builder.chart.data.get` в черновике отчёта. Проверочные объекты — постоянные изменения: включите их в подтверждённый пакет и удалите после проверки. Если так проверить нельзя, честно назовите непроверенное условие.';
$MESS['BICONNECTOR_AGENT_GUIDE_SKILL_DATA_2'] = '## Скилл: правила SQL и подбор периода

### Обязательные правила

1. Пишите SQL для Trino в схеме `bitrix24`. Таблицы указывайте как `"bitrix24"."TABLE_NAME"`.
2. Перечисляйте только нужные колонки. `SELECT *` не используйте.
3. Не используйте синтаксис PostgreSQL (`::TIMESTAMP`) или ClickHouse (`toDate`).
4. Давайте колонкам устойчивые понятные псевдонимы.
5. Не угадывайте поля и ключи: сначала проверьте схему.
6. Ограничивайте датированную основную таблицу по периоду до тяжёлых `JOIN`, насколько позволяет структура запроса.
7. Обычный запрос за период по умолчанию целиком укладывается в 10 000 строк.
8. Параметры отчёта добавляйте только по подтверждённым кодам и проверяйте поведение без параметра.

### Стоп-условие: дата в каждой ветке

Пока датасет в разработке, нельзя выполнять запрос, если хоть один подзапрос, CTE или чтение таблицы с датой не ограничены явным коротким периодом. Условие ставьте внутри своей ветки, как можно ближе к чтению таблицы. Фильтр во внешнем запросе, фильтр только основной таблицы, `LIMIT`, фильтр графика или расчёт на оптимизатор требование не выполняют.

Таблицу без даты внутри той же ветки свяжите с датированной сущностью и ограничьте по её дате. Если надёжной даты нет, остановите разработку этой ветки и согласуйте с пользователем другую модель данных.

До первого запуска составьте перечень всех CTE, подзапросов и чтений таблиц и проверьте период у каждого датированного источника. Запросы разработки выполняйте через `execute_sql` с `limit`, не больше 1000.

### Подбор периода по умолчанию

Период по умолчанию подбирайте по плотности данных, а не назначайте календарный месяц.

1. Зафиксируйте последнюю дату с данными как правую границу. Между проверками её не меняйте.
2. Расширяйте период назад по ступеням: 1 день → 3 дня → 7 дней → 14 дней → 21 день → 1 календарный месяц. Ступени не пропускайте.
3. На каждой ступени выполните пару запросов одной логики: `COUNT(*)` без итоговых `ORDER BY` и `LIMIT` — полное число строк после всех `JOIN`, фильтров и преобразований; затем рабочий запрос с `LIMIT 10000` как защита.
4. Продолжайте, пока полный подсчёт содержит данные и не больше 10 000 строк. При первом превышении вернитесь к последней прошедшей ступени. Границу можно уточнить, добавляя по одному дню с новым `COUNT(*)`.
5. Период по умолчанию не длиннее одного месяца. Оставляйте запас до предела на дозагрузку данных.
6. Если уже 1 день больше 10 000 строк, не переходите к часам: сократите результат выбором колонок, ранними фильтрами, устранением размножающих `JOIN` или предварительной агрегацией.

Ровно 10 000 строк в ответе с `LIMIT 10000` не доказывают полноту: проверьте `COUNT(*)`. Зафиксируйте колонку даты, правую границу, все ступени с числом строк и итоговый период.

Подобранный период станет значением по умолчанию фильтра `time_range`: явный диапазон `ГГГГ-ММ-ДД : ГГГГ-ММ-ДД` или скользящее значение `Last week` или `Last month`, если оно покрывает тот же объём. `Last quarter` из справки берите, только когда квартал прошёл ту же проверку.

Нужен анализ шире, чем помещается в 10 000 детальных строк, — сделайте агрегированный датасет для этого диапазона или явно назовите неподдерживаемый диапазон. Одного широкого фильтра периода мало.

### Шаблон периода

Явные границы дат держите, пока не проверены состав данных, `JOIN`, гранулярность, граничные даты, контрольные значения и полный объём периода. Затем замените явные границы во всех ветках проекта SQL шаблоном периода отчёта. Повторите контрольные запросы на тех же границах и подтвердите, что результат не изменился. Для существующего датасета из SQL используйте `update_dataset` (REST — `biconnector.builder.dataset.update`) с полным новым `sql`. Новый датасет через `create_dataset_from_sql` (REST — `biconnector.builder.dataset.add`) нужен для отдельного варианта данных; замену привязок графиков согласуйте с пользователем.

```sql
SELECT
    entity_id,
    created_date,
    amount
FROM "bitrix24"."source_table"
WHERE 1 = 1
{% if from_dttm is defined and from_dttm is not none and from_dttm != \'\' and from_dttm != \'None\' %}
  AND created_date >= from_iso8601_timestamp(\'{{ from_dttm }}\')
{% endif %}
{% if to_dttm is defined and to_dttm is not none and to_dttm != \'\' and to_dttm != \'None\' %}
  AND created_date < from_iso8601_timestamp(\'{{ to_dttm }}\')
{% endif %}
```

Это структура, а не готовый запрос: имена полей и таблиц подтвердите по схеме. Диапазон полуоткрытый: `to_dttm` — начало следующего интервала. Для поля типа `DATE` приводите значения через `CAST(... AS DATE)` после проверки типов. Если дочерняя таблица даёт несколько строк на сущность, агрегируйте её в CTE до соединения и ставьте шаблон периода в каждую ветку с датой.

Проверка `is defined` обязательна. Колонки датасета BI-сервис получает, выполняя SQL без дат периода; без неё в запросе остаётся текст `{{ from_dttm }}`, и `create_dataset_from_sql` (REST — `biconnector.builder.dataset.add`) получает отказ. Так же адаптируйте SQL, взятый из готового датасета. Если создание датасета с шаблоном отвечает `BI_UNAVAILABLE`, не повторяйте тот же вызов: проверьте `is defined` в каждом условии периода и выполните тот же SQL на явных границах.

Параметр отчёта подставляйте функцией `url_param()` по коду из настроек отчёта, например `{% if url_param(\'current_user\') %} AND assigned_by_id = CAST({{ url_param(\'current_user\') }} AS BIGINT) {% endif %}`. Параметр не защищает данные: права проверяет пользователь или администратор.

### Проверка запроса

1. Выполните запрос на коротком периоде с явными границами.
2. Проверьте типы колонок и отсутствие ошибок SQL.
3. Сравните число уникальных основных сущностей до и после `JOIN`.
4. Проверьте граничные даты и `NULL` после `LEFT JOIN`.
5. Убедитесь, что денежные суммы не размножились и возвращаются только нужные колонки.
6. Оцените число строк и риск превысить 10 000.
7. После замены шаблоном повторите контрольные значения на тех же границах.';
$MESS['BICONNECTOR_AGENT_GUIDE_SKILL_CHARTS_TITLE'] = 'Скилл: графики и фильтры';
$MESS['BICONNECTOR_AGENT_GUIDE_SKILL_CHARTS_1'] = '## Скилл: графики

### Договор графика

До выбора типа запишите:
- вопрос бизнеса и действие пользователя;
- гранулярность одной строки входных данных;
- меру, измерение, колонку даты и единицу времени;
- ожидаемое число категорий и правила для `NULL` и «Прочее»;
- порядок сортировки и смысл цвета;
- фильтры, которые влияют на график;
- контрольное число или таблицу для сверки.

Если договор сформулировать нельзя, график не проектируйте: сначала исправьте смысл датасета.

### Выбор типа

`create_chart` строит типы `big_number`, `line`, `bar`, `pie`, `table` и `scatter`.

| Вопрос бизнеса | Тип | Данные и настройки | Частые ошибки | Проверка |
|---|---|---|---|---|
| Каково текущее значение? | `big_number` | Одна именованная мера, явный период | Показатель без периода; смешение суммы и количества; нет единицы | Сверить с контрольным SQL, проверить пустой период |
| Как значение меняется во времени? | `line` | Настоящая колонка даты в `xAxis`, одна или несколько сопоставимых мер | Месяц текстом на оси и сортировка по алфавиту; слишком много точек | Хронология, границы периода, пропуски |
| Как меняется значение по периодам и категориям? | `bar` | Колонка даты в `xAxis`, мера; категории — в `dimensions` как разбивка столбцов | Категория на оси X; слишком много категорий в разбивке; тонкие столбцы | Хронология, состав разбивки, подписи |
| Какие категории больше? | `table` или `pie` | Категория в `dimensions`, мера, разумный предел строк; `pie` — только при немногих категориях | Случайный порядок; обрезанные длинные подписи | Порядок, верхние N, подписи |
| Какова структура целого? | `pie` | Одна мера, одно измерение, немного категорий | Десятки секторов; несколько мер как секторы | Сумма долей, знаменатель, малые сегменты |
| Как отдельные значения распределены во времени? | `scatter` | Колонка даты в `xAxis`, мера; точки временного ряда | Числовая или текстовая колонка в `xAxis`; точки толкуются как связь двух признаков | Выбросы, масштаб |
| Нужны точные записи? | `table` | Только нужные колонки, ссылка на сущность | Попытка показать весь источник; обрезанные колонки | Полный объём, сортировка, ссылки |

Других типов инструменты не создают. У `bar`, `line` и `scatter` ось X всегда временная: категорий и чисел на ней не бывает. Связь двух числовых признаков этими типами не показать. Воронку покажите таблицей `table`: стадия в `dimensions` и мера; по ответу `get_chart_data` проверьте, что строки идут в порядке стадий. Если вопрос не решается этими типами, скажите пользователю, что график можно настроить в BI Конструкторе вручную.

### Правила настройки

- Колонку даты задавайте явно в `temporalColumn`: по ней график реагирует на фильтр периода отчёта. Ось времени — дата, а не строка: не сортируйте месяцы и недели как текст.
- У `bar`, `line` и `scatter` передавайте в `xAxis` колонку даты, обычно ту же, что `temporalColumn`. Без `xAxis` осью станет первая колонка `dimensions`. Остальные колонки `dimensions` делят график на серии.
- Каждой мере давайте короткое название в `label`. SQL-выражение и техническое имя агрегата в легенде не оставляйте.
- `pie` и `big_number` берут ровно одну меру. `pie` требует хотя бы одно измерение.
- `rowLimit` задаёт предел строк графика; держите его осмысленным для типа.
- Колонки дат в `filters` графика фильтруйте только оператором `between`.
- Порядок стадий и приоритетов не должен зависеть от алфавита подписей.
- Один и тот же статус имеет один цвет во всём отчёте. Цвет не единственный носитель смысла. Рост показателя, который означает ухудшение, например положительное число дней просрочки, не окрашивается зелёным.
- `replace_chart_config` заменяет конфигурацию целиком: сначала прочитайте график через `get_chart` и передайте всё, что нужно сохранить. После смены типа проверьте меры и измерения заново.

### Название графика и подпись в отчёте

Различайте настоящее название графика и подпись карточки в одном отчёте.
- Просьба переименовать график — `update_chart_metadata` с `name`. Проверьте результат через `get_chart`.
- Операция раскладки `rename_chart_title` меняет только подпись карточки в этом отчёте (`sliceNameOverride`), сам график не переименовывает. Используйте её, только когда пользователь просит другое название именно в этом отчёте.
- Вид отчёта не доказывает переименование: проверяйте название ответом `get_chart`.

### Приёмка графика

1. Прочитайте строки графика через `get_chart_data` и убедитесь, что ошибки нет.
2. Сверьте значение с контрольным запросом.
3. Проверьте период, колонку даты, гранулярность и границы.
4. Проверьте сортировку, верхние N, «Прочее», `NULL` и пустой результат.
5. Проверьте подписи мер и единицы.
6. Примените все фильтры отчёта и проверьте, что график на них реагирует.
7. После записи прочитайте график и отчёт заново.';
$MESS['BICONNECTOR_AGENT_GUIDE_SKILL_CHARTS_2'] = '## Скилл: фильтры отчёта

Фильтры отчёта задаёт `set_dashboard_content` в `filters`. Список заменяет прежние фильтры целиком: передавайте все фильтры отчёта.

Виды фильтров:
- `time_range` — период. В отчёте он обязателен, с непустым `defaultValue`.
- `value` — выбор значений колонки: нужны `datasetId` и `column`.
- `range` — числовой диапазон колонки: нужны `datasetId` и `column`.

`chartIds` фильтра — его область действия. Без `chartIds` фильтр действует на все графики вызова.

### Правила

- Фильтр периода действует на все графики, для которых дата имеет смысл. Значение по умолчанию — подобранный период из раздела `skill-data`.
- Период внутри графика — техническое начальное ограничение объёма. Фильтр периода отчёта его переопределяет для анализа. Не убирайте период графика только потому, что в отчёте есть фильтр.
- Каждый фильтр даёт пользователю осмысленный выбор. Фильтр с одним постоянным значением не создавайте без явной причины от пользователя.
- Колонка фильтра `value` или `range` есть в датасете каждого графика из `chartIds`. Одинаковое название фильтра не доказывает совместимость колонок.
- Проверьте, где фильтр действует у виртуального датасета: внутри SQL через шаблон или снаружи. Фильтр после агрегации может менять смысл меры.
- Значения выбора берите из `get_filter_values`: в `appliedFilters` передавайте `values_for_filter` без изменений.
- Задавайте фильтр `time_range` на весь отчёт, без `chartIds`. Период с `chartIds` на часть графиков в интерфейсе действует только на них, а данные `get_chart_data` BI-сервис читает с этим периодом на всех графиках: числа разойдутся.
- Одна колонка — одна область: фильтры `value` и `range` с одним именем колонки, даже из разных датасетов, задавайте с одинаковым `chartIds`. Иначе вызов получит отказ.
- Данные `get_chart_data` (REST — `biconnector.builder.chart.data.get`) учитывают период отчёта и внутренний период графика вместе. После сохранения графика в интерфейсе BI эти данные для датасета без шаблона периода могут не учитывать период: сверяйте числа в интерфейсе.

### Чего инструменты не настраивают

Через инструменты и методы нельзя настроить зависимость одного фильтра от другого, фильтр «Структура компании», фильтр единицы времени, пресеты фильтров и кросс-фильтры. В методике BI Конструктора эти настройки рекомендованы:
- каждый новый фильтр, кроме периода, единицы времени и структуры компании, зависит от периода по дате, и его значения ограничены выбранным периодом;
- для задач и сотрудников вместо пары фильтров «Сотрудник» и «Отдел» — один фильтр «Структура компании», без зависимости от периода;
- фильтр единицы времени — день, неделя, месяц — действует только на графики динамики и не меняет даты в детальной таблице.

Если пакет требует такой настройки, скажите об этом пользователю до подтверждения. Предложите сделать её самому в BI Конструкторе после сборки агентом, или оставьте без неё и назовите влияние.

### Отчёты по задачам и сотрудникам

- Длинные подписи — сотрудники, отделы, постановщики, статусы — должны читаться целиком при обычной ширине экрана. При многих длинных подписях берите `table` с сортировкой по смыслу и достаточной шириной (разделы `layout-*`): у `bar` ось X временная, подписи категорий видны только в легенде.
- У динамики с большим числом точек ограничьте детализацию.
- Детальная таблица занимает всю ширину строки. В ней без дополнительных действий видны задача, ответственный, постановщик, срок, статус, просрочка и ссылка.
- Требование «всё на одном экране» не выполняйте ценой нечитаемых подписей и сжатой таблицы. Для отчёта руководителя допустима прокрутка в порядке «показатели → обзор → динамика → детали».
- Если сложности задачи нет отдельным надёжным полем, допустима оценка по приоритету — назовите её пользователю. Не называйте число задач полной загрузкой сотрудника без данных о плановых трудозатратах, доступном времени и отсутствиях.';
$MESS['BICONNECTOR_AGENT_GUIDE_SKILL_CHANGE_TITLE'] = 'Скилл: доработка существующего отчёта';
$MESS['BICONNECTOR_AGENT_GUIDE_SKILL_CHANGE_1'] = '## Скилл: доработка существующего отчёта

Используйте для любой правки существующего отчёта, графика, фильтра или датасета. Правила раздела `skill-flow` — период, данные, подтверждение, приёмка — остаются обязательными. Цель — сделать только нужный объём и сохранить привычный сценарий пользователя.

### 1. Целевой объект и безопасный режим

1. Найдите отчёт и прочитайте его: `get_dashboard_meta`, `get_dashboard_layout`.
2. Определите статус: собственный черновик, опубликованный, системный или из Маркета.
3. Выберите режим:
   - собственный черновик — правьте его после подтверждения пакета;
   - системный или из Маркета — только копия;
   - опубликованный или нужный нескольким аудиториям — копия-черновик или отдельное согласие снять публикацию;
   - статус или владелец неясны — исследуйте только чтением, ничего не записывайте до выяснения.
4. Не создавайте дубль, если текущий объект можно безопасно доработать и пользователь выбрал его.

### 2. Рабочий период

Проверьте инвариант периода из раздела `skill-rules`. Если фильтр периода отсутствует или неисправен, сначала исправьте его. Это отдельное обязательное изменение.

### 3. Исходное состояние

До проектирования зафиксируйте то, что нужно для сравнения:
- раскладку и `version` из `get_dashboard_layout`;
- затронутые графики, фильтры, датасеты и их связи;
- период и значения фильтров контрольного сценария;
- контрольные значения затронутых и важных незатронутых показателей из `get_chart_data`;
- существующие ошибки и пустые состояния.

Не копируйте чувствительные данные без необходимости.

### 4. Вид доработки

1. Раскладка — место, размер, порядок, разделы.
2. Представление — заголовок, подписи без смены расчёта.
3. Изменение графика — мера, измерение, сортировка, предел строк, колонка даты.
4. Новый элемент — график, показатель, таблица, заголовок, фильтр.
5. Фильтры — область действия, значения по умолчанию, параметры.
6. Смысл и данные — формула, датасет, SQL, источник, `JOIN`, гранулярность, логика дат.
7. Удаление или замена элемента.
8. Исправление — неверное значение, пустой результат, ошибка запроса.

По отношению к согласованному результату пожелание — дефект, уточнение, улучшение, новый объём или замена решения. Дефект и уточнение ведите в действующем пакете. Для улучшения, нового объёма и замены покажите изменение пакета и получите подтверждение.

### 5. Зона влияния

Изменение не локальное только потому, что пользователь назвал один график. Проследите связи от изменяемого объекта к потребителям.
- Локальная — меняются только раскладка или представление. Проверьте изменённый участок, читаемость, неизменность состава графиков, контрольных значений и фильтров.
- Связанная — меняется график, фильтр или параметр. Проверьте сам объект, его датасет, входящие фильтры, соседние элементы и показатели на той же мере или источнике.
- Системная — меняются расчёт, SQL, датасет, источник, связь, гранулярность или логика дат. Проверьте весь контур данных: все графики и фильтры на изменённом датасете, количества, суммы, уникальность, `NULL`, даты, предел 10 000 строк и весь отчёт.

При сомнении берите более широкую зону. После исследования её можно сузить с объяснением.

### 6. Пакет доработки

Покажите пользователю: что изменится, добавится, удалится и что останется прежним; зачем это пользователю отчёта; затронутые графики, фильтры и данные; нужна ли копия; критерии приёмки и объём проверки; известные ограничения. Получите подтверждение изменяемой части.

### 7. Реализация

1. Меняйте только согласованные объекты и нужные зависимости.
2. Перед правкой общего датасета проверьте, нет ли локального решения без дублирования логики.
3. Не перезаписывайте параллельные изменения. Раскладку применяйте с `version` из своего чтения. Конфликт версии — признак чужой правки: перечитайте отчёт и сравните с исходным состоянием. Если изменения пересекаются, остановите эту часть и согласуйте с пользователем.
4. После записи прочитайте каждый изменённый объект заново.
5. Если зона влияния выросла, остановите новую часть, обновите пакет и получите подтверждение.

### 8. Сравнение «до и после»

1. Повторите контрольный сценарий с тем же периодом и фильтрами.
2. Убедитесь, что ожидаемое изменение появилось и отвечает вопросу бизнеса.
3. Сравните контрольные значения. Незапланированное отличие — дефект, пока причина не объяснена.
4. Проверьте всё в зоне влияния.
5. После исправления повторите затронутую проверку.

Передайте: какой отчёт и что изменено, что теперь может пользователь, какой сценарий проверен, что намеренно не менялось и что осталось непроверенным. Если готова только часть пакета, называйте результат черновиком и назовите точку продолжения.';
$MESS['BICONNECTOR_AGENT_GUIDE_SKILL_CHECK_TITLE'] = 'Скилл: приёмка и передача результата';
$MESS['BICONNECTOR_AGENT_GUIDE_SKILL_CHECK_1'] = '## Скилл: приёмка и передача результата

### Полнота периода

1. Перед приёмкой подтвердите полноту периода запросом `COUNT(*)` без итогового `LIMIT`.
2. Полный результат больше 10 000 строк — не проверяйте и не передавайте отчёт на обрезанной выборке. Уменьшите период или агрегируйте датасет и повторите подсчёт.
3. Для приёмки выберите представительный период: временно поднимите предел выборки с 1000 до не более 10 000 строк, посмотрите фактический диапазон дат и выберите период, который выборка покрывает. Сохранённое значение фильтра по умолчанию при этом не меняйте.

### Проверка отчёта

1. Прочитайте отчёт заново: `get_dashboard_meta` и `get_dashboard_layout`.
2. Прочитайте строки всех графиков через `get_chart_data` за короткий период по умолчанию, за представительный период и за пустой период.
3. Сверьте ключевые показатели с контрольными запросами.
4. Проверьте названия, подписи мер, единицы, сортировки, пустые категории, форматы денег и процентов.
5. Проверьте, что фильтр периода и остальные фильтры меняют все ожидаемые графики. Внутренний период графиков не мешает фильтру отчёта.
6. Проверьте раскладку по разделу `layout-read`: порядок чтения, нет пустых строк, подписи карточек.
7. Оцените отчёт как путь пользователя от сигнала к причине и действию: разделы, понятность терминов, нет перегрузки.
8. Найденные проблемы исправьте в рамках пакета и повторите проверку после записи.

Для отчёта по задачам проверьте на периоде с реальными данными: полные подписи сотрудников и отделов, число точек динамики, видимость обязательных колонок таблицы, выделение просрочки и ссылку на задачу.

Внешний вид отчёта — обрезку подписей, наложения, цвета — инструменты не показывают. Не утверждайте, что отчёт выглядит правильно: попросите пользователя открыть отчёт и прислать снимок экрана или подтвердить вид.

Время загрузки инструменты не измеряют. Не обещайте скорость. Если пользователь жалуется на скорость, сократите период по умолчанию, объём датасета и число размножающих `JOIN`, сохранив контрольные значения.

### Чек-лист перед передачей

- [ ] Фильтр периода есть, у него непустое значение по умолчанию не длиннее месяца, и он действует на все графики с датой.
- [ ] `COUNT(*)` за период по умолчанию не больше 10 000 строк.
- [ ] В SQL нет `SELECT *`, синтаксис Trino, шаблон периода во всех ветках с датой проверен.
- [ ] Имена колонок, ключи и типы проверены по схеме, гранулярность сформулирована.
- [ ] `JOIN` не размножает сущности, суммы проверены на контрольном срезе.
- [ ] Тип каждого графика выбран по вопросу бизнеса, меры названы понятно.
- [ ] Каждый график отдаёт данные без ошибки и сверен с контрольным значением.
- [ ] Переименование графика проверено ответом `get_chart`, подпись карточки использована только по просьбе.
- [ ] Раскладка следует порядку «показатели → обзор → динамика → детали».
- [ ] Каждый фильтр даёт осмысленный выбор.
- [ ] Отчёт остаётся черновиком, если публикацию не подтвердили.
- [ ] Права, роли и зоны видимости агент не менял.

### Передача результата

Предлагайте пользователю открыть отчёт только после проверки. Ссылку на отчёт берите из поля `url` ответа REST `biconnector.builder.dashboard.add`, `.get`, `.copy` или `.list`, не собирайте её сами и не заменяйте номером отчёта. Сначала сообщите статус и где находится отчёт, затем не больше трёх коротких блоков:
- **сделано** — что создано и изменено;
- **проверено** — период, контрольные значения, фильтры;
- **осталось** — что не сделано или не проверено и почему.

Не повторяйте один факт в нескольких блоках и не описывайте хронологию вызовов. Если проверка не завершена, называйте отчёт черновиком или текущей версией и не пишите «готово». Не называйте пакет выполненным, если хоть один согласованный пункт не реализован или не проверен. Источники, поля, SQL и диагностику добавляйте по просьбе или когда без них непонятно существенное ограничение.

Различайте статусы: «сохранён» — объект записан в BI; «данные проверены» — данные каждого графика прочитаны без ошибки; «готов» — проверка пройдена и пользователь подтвердил вид. Локальный HTML-файл, картинка или таблица вне BI Конструктора не результат: отчёт есть, только если он создан в BI и прочитан повторно. Через REST публикации нет: отчёт публикует пользователь в интерфейсе BI. MCP-инструмент `publish_dashboard` вызывайте только после явного согласия пользователя.

Через BI REST публикации отчёта нет и не будет. Не придумывайте методы dashboard.publish и параметр isPublished. Чтобы опубликовать отчёт, предложите пользователю открыть его в интерфейсе BI Конструктора и выбрать команду «Опубликовать».

Запись графика проверяется до сохранения: таблице нужна хотя бы одна мера или колонка; круговой диаграмме и показателю — ровно одна мера; колонки мер, измерений, оси и фильтров должны быть в датасете; `SUM` и `AVG` — только по числовой колонке. Отказ REST `INVALID_ARGUMENT` называет поле в `validation[].field`: исправьте это поле по тексту ошибки, не перебирайте варианты аргументов.

Если запись ответила 502, 504, `BI_UNAVAILABLE` или исход неизвестен, сначала прочитайте состояние через `*.list` или `*.get`, затем решайте о повторе. Не повторяйте создание и копирование вслепую: появятся дубли.

Короткий сценарий проверки для пользователя — период, фильтр и ожидаемый результат — давайте, если он нужен для приёмки.

Если пользователь мало знаком с BI, предложите короткий словарь только тех терминов, которые есть в его отчёте: датасет, мера, измерение, фильтр, период, черновик, публикация.

Напомните проверить права группы отчёта: агент даёт рекомендацию, а настраивает пользователь или администратор.';
$MESS['BICONNECTOR_AGENT_GUIDE_LAYOUT_READ_TITLE'] = 'Раскладка: чтение отчёта';
$MESS['BICONNECTOR_AGENT_GUIDE_LAYOUT_READ_1'] = '## Раскладка: чтение отчёта

Раскладка — где стоят графики отчёта: вкладки, строки, порядок, ширина и высота карточек, заголовки разделов. Агент меняет раскладку пакетом операций, а не правкой отчёта по координатам. Разделы раскладки:
- `layout-read` — чтение и проверка раскладки, этот раздел;
- `layout-batch` — пакет операций, `dryRun` и версия;
- `layout-refusals` — отказы и что с ними делать.

Вызовы:
- MCP: `get_dashboard_layout` — чтение, `apply_dashboard_layout` — пакет операций. Оба в наборе `bi_dashboards`.
- REST: `biconnector.builder.dashboard.layout.get` — чтение, `biconnector.builder.dashboard.layout.apply` — пакет операций.

Оба входа принимают одинаковые аргументы и дают одинаковый ответ. Одинаковые отчёт, версия и пакет дают одинаковый результат или отказ.

### Чтение

Параметр — `dashboardId`, идентификатор отчёта из `list_dashboards` или `create_dashboard`. Чтение ничего не меняет и работает для опубликованного отчёта.

Ответ:
- `id` — отчёт;
- `published` — опубликован ли отчёт; записать раскладку можно только в черновик;
- `version` — версия раскладки, нужна для записи;
- `layout.charts` — графики: `componentId`, `chartId`, `title`, `width`, `height`, `parentId`, `index`, `tabPath`;
- `layout.rows` — строки: `componentId`, `parentId`, `index`;
- `layout.tabs` — вкладки: `componentId`, `title`, `parentId`;
- `layout.headers` — заголовки разделов: `componentId`, `text`, `headerSize`, `parentId`;
- `layout.others` — прочие элементы — колонки, тексты, разделители: `componentId`, `type`, `parentId`, `width`;
- `warnings` — замечания к раскладке: `code` и `componentId`.

`componentId` — идентификатор карточки в раскладке. `chartId` — идентификатор графика из `list_charts`. Операции принимают любой из них. `title` графика — подпись карточки в этом отчёте. `index` — место среди соседей внутри родителя, с нуля. `tabPath` — вкладки, в которых стоит график. Корень сетки отчёта — `GRID_ID`.

Ширина — в колонках сетки от 1 до 12: в строке 12 колонок. Высота — в условных единицах от 10 до 200.

### Замечания

`warnings` не мешают читать отчёт. Часть замечаний исправляют служебные операции пакета:
- `empty_row` — пустая строка; исправляет `delete_empty_rows`;
- `parent_path` — путь родителей карточки не совпадает со структурой; исправляет `repair_parent_paths`;
- `empty_header` — заголовок без текста; исправьте `update_header` или удалите `delete_header`.

Структурные нарушения запрещают запись: нет корня, цикл, повторы или неизвестные элементы в структуре, недостижимая карточка, у графика нет `chartId`. Такой отчёт агент не чинит. Сообщите пользователю, что раскладку отчёта нужно поправить в BI Конструкторе, и продолжайте работу с данными.

### Порядок чтения отчёта

Хорошая раскладка ведёт пользователя от сигнала к причине и действию:
1. показатели `big_number` — первая строка;
2. обзор — главные графики сравнения;
3. динамика — графики по времени;
4. детали — таблица на всю ширину строки.

Проверьте по ответу чтения:
- графики стоят в согласованных разделах, на нужных вкладках и в нужном порядке;
- нет пустых строк и пустых заголовков;
- одиночный график в строке занимает всю ширину, а графики одной строки заполняют её;
- графики одной строки одинаковой высоты, если они связаны по смыслу;
- графики с длинными подписями и таблицы достаточно широкие;
- копия графика для попарного сравнения стоит рядом с исходным, если пользователь просил сравнивать.

Как выглядит отчёт на экране — обрезку подписей и наложения — ответ не показывает. Попросите пользователя посмотреть отчёт после записи.';
$MESS['BICONNECTOR_AGENT_GUIDE_LAYOUT_BATCH_TITLE'] = 'Раскладка: пакет операций';
$MESS['BICONNECTOR_AGENT_GUIDE_LAYOUT_BATCH_1'] = '## Раскладка: пакет операций

Пакет — список операций, которые применяются по порядку и целиком: либо все, либо ни одной. Каждая следующая операция видит результат предыдущих.

Параметры `apply_dashboard_layout` и `biconnector.builder.dashboard.layout.apply`:
- `dashboardId` — целое от 1, обязательный.
- `operations` — список от 1 до 50 операций, обязательный.
- `version` — версия из чтения. Обязательна без `dryRun`.
- `dryRun` — `true` предсказывает результат и ничего не записывает. По умолчанию `false`.

### Порядок работы

1. Прочитайте раскладку и запомните `version`.
2. Соберите пакет из операций по ответу чтения. Идентификаторы берите только из ответа.
3. Вызовите пакет с `dryRun: true`. Ответ — итоговая раскладка, `summary` и предсказанная `version`. Отчёт и его версия не меняются.
4. Покажите пользователю понятный итог: какой отчёт, порядок разделов и графиков до и после, относительные размеры. Технические замечания показывайте только при ошибке, риске или по просьбе.
5. Получите подтверждение пакета, если раскладка не входила в уже подтверждённый пакет.
6. Вызовите тот же пакет без `dryRun` и с `version` из шага 1. Запись идёт сразу, без второго шага.
7. Сверьте ответ: `changed: true`, `baseVersion` равна прочитанной версии. `version` ответа — версия после записи.
8. Прочитайте раскладку заново: она совпадает с ответом пакета.

Ответ пакета — те же поля, что у чтения, и ещё `dryRun`, `changed`, `baseVersion`, `summary` — `lines`, строки сводки на английском, и `changes`, число изменений.

### Адрес графика

Операция находит график по `componentId` или `chartId` — один из двух. Опорный график — `referenceComponentId` или `referenceChartId`. У `swap_charts` — `firstComponentId` или `firstChartId` и `secondComponentId` или `secondChartId`. Заголовок — `componentId` или `currentText`: текст сравнивается без учёта регистра. Лишний ключ в операции — отказ.

### Операции

| Операция | Обязательно | Необязательно |
|---|---|---|
| `add_chart_to_new_row` | `chartId`, `title` | `width` (12), `height` (50), `parentId` (GRID при ROOT→GRID; первая TAB по `TABS.children` при ROOT→TABS), `index` (в конец) |
| `move_chart_before`, `move_chart_after` | график, опорный график | — |
| `move_chart_to_row` | график, `rowId` | `index` (в конец) |
| `move_chart_to_new_row` | график | `parentId` (GRID при ROOT→GRID; первая TAB по `TABS.children` при ROOT→TABS), `index` |
| `move_chart_to_tab` | график, `tabId` | `rowId` (иначе новая строка), `index` |
| `swap_charts` | два графика | — |
| `resize_chart` | график, `width` и/или `height` | — |
| `rename_chart_title` | график, `title` | — |
| `add_header_before_chart` | опорный график, `text` | `headerSize` (`MEDIUM_HEADER`) |
| `upsert_header_before_chart` | опорный график, `text` | `headerSize` (`MEDIUM_HEADER`) |
| `update_header` | заголовок, `text` и/или `headerSize` | — |
| `delete_header` | заголовок | — |
| `delete_empty_rows` | — | — |
| `repair_parent_paths` | — | — |

- `add_chart_to_new_row` ставит график в отчёт в новой строке; `title` — подпись карточки. График должен существовать и быть доступен пользователю, в отчёте его ещё нет, а у отчёта есть фильтр `time_range`. В одном пакете — не больше 10 таких операций. Фильтры, которые действовали на все графики отчёта, начинают действовать и на новый график.
- `move_chart_before` и `move_chart_after` ставят график в строку опорного графика рядом с ним. Строка, которая опустела после переноса, удаляется сама. `delete_empty_rows` убирает пустые строки, которые уже были в отчёте.
- `rename_chart_title` меняет только подпись карточки в этом отчёте. Название самого графика меняет `update_chart_metadata` (раздел `skill-charts`).
- `add_header_before_chart` добавляет заголовок раздела перед строкой графика. `upsert_header_before_chart` ищет HEADER по полному тексту во всём отчёте без учёта регистра и переносит его перед строкой графика; без совпадения создаёт новый, при нескольких отказывает с `ambiguous_header`. Без `headerSize` размер становится `MEDIUM_HEADER`, в том числе у найденного заголовка. Размер заголовка — `SMALL_HEADER`, `MEDIUM_HEADER` или `LARGE_HEADER`.
- `swap_charts` меняет два графика местами.

Вкладки и строки операции не создают, кроме новой строки. Новую вкладку пакет не добавляет: если она нужна, скажите пользователю, что он добавит её в BI Конструкторе.';
$MESS['BICONNECTOR_AGENT_GUIDE_LAYOUT_BATCH_2'] = '## Раскладка: правила пакета

### Размеры

- Ширина из пакета — от 1 до 12, высота — от 10 до 200. Проверяются значения, которые задал пакет, в конце пакета.
- Сумма ширин карточек строки не больше 12, если пакет её увеличил. Иначе отказ называет последнюю операцию, которая увеличила сумму.
- Одиночный график растягивайте на всю ширину: `width` 12. Два графика в строке — по 6, три — по 4, или в пропорции по смыслу, но в сумме 12.
- Чтобы поставить график в заполненную строку, в том же пакете уменьшите ширину соседей через `resize_chart`. Размеры и сумма ширин проверяются по итогу пакета.

### Полная схема отчёта

Для новой раскладки отчёта соберите один пакет: перечислите все графики, задайте каждому положительную высоту и заполните ровно 12 колонок в каждой строке. Типовой порядок пакета:
1. переносы графиков в нужные строки и порядок;
2. заголовки разделов `add_header_before_chart` перед первым графиком каждого раздела;
3. `resize_chart` для ширины и высоты;
4. `delete_empty_rows` в конце.

Новый пустой отчёт сначала заполните графиками и фильтрами через `set_dashboard_content`, затем уточните раскладку пакетом. В отчёт с готовой раскладкой новый график добавляйте `add_chart_to_new_row`: повторный `set_dashboard_content` заменит раскладку целиком, и заголовки и вкладки пропадут.

### Версия

`version` — отпечаток канонической проекции раскладки и областей фильтров из `start`. Версия меняется при изменении этой проекции; запись других полей и возврат к прежней проекции не гарантируют новую версию.
- Запись без `dryRun` требует `version`. Если версия отчёта уже другая, пакет не применяется: отказ `VERSION_CONFLICT`.
- Пакет, который ничего не меняет, — отказ `INVALID_ARGUMENT` с причиной `no_changes`. Это значит, что раскладка уже такая, как нужно: прочитайте её и продолжайте.
- Версия ловит только правку, сделанную до того, как пакет прочитал отчёт. Правку в интерфейсе BI Конструктора, сделанную во время записи пакета, пакет перезапишет. Если пользователь работает с отчётом в это же время, договоритесь о паузе.

### Пример

Поставить показатель в начало отчёта на всю ширину и подписать раздел:

```json
{
  "dashboardId": 15,
  "version": "<version из чтения>",
  "operations": [
    {"operation": "move_chart_to_new_row", "chartId": 42, "index": 0},
    {"operation": "resize_chart", "chartId": 42, "width": 12, "height": 30},
    {"operation": "add_header_before_chart", "referenceChartId": 42, "text": "Главные показатели"},
    {"operation": "delete_empty_rows"}
  ]
}
```

Идентификаторы в примере условные: берите их из ответа чтения.

### Сводка для пользователя

Сводку `summary` пакета пользователю не пересказывайте построчно. Опишите результат словами: какие разделы, какие графики в каком порядке и какой ширины.';
$MESS['BICONNECTOR_AGENT_GUIDE_LAYOUT_REFUSALS_TITLE'] = 'Раскладка: отказы';
$MESS['BICONNECTOR_AGENT_GUIDE_LAYOUT_REFUSALS_1'] = '## Раскладка: отказы

В MCP отказ приходит ошибкой с текстом причины. В REST — `error` с `code`, `message` и `data`. Отказ пакета ничего не записывает.

### Ошибка операции

Ошибочная операция отклоняет весь пакет. REST: `INVALID_ARGUMENT`, в `data` — `index` операции с нуля, её `operation` и `reason`. MCP: текст вида `operations[2] move_chart_to_row: chart_not_found.`.

Причины `reason`:
- `unknown_operation`, `unknown_key`, `required_field`, `invalid_field`, `invalid_address` — неверная форма операции: имя, лишний или пропущенный ключ, тип или длина значения. Исправьте операцию по таблице раздела `layout-batch`.
- `chart_not_found`, `header_not_found`, `node_not_found`, `parent_not_found` — нет графика, заголовка, элемента или родителя с таким идентификатором. Перечитайте раскладку и возьмите идентификатор из ответа.
- `ambiguous_header` — по `currentText` нашлось несколько заголовков. Адресуйте заголовок по `componentId`.
- `same_chart` — операция ссылается на один и тот же график дважды.
- `chart_already_in_layout` — график уже стоит в отчёте. Переносите его, а не добавляйте.
- `chart_not_accessible` — графика нет или пользователь не может его открыть.
- `no_time_range` — у отчёта нет фильтра `time_range`. Сначала добавьте его через `set_dashboard_content`.
- `chart_not_in_row`, `row_not_in_tab`, `invalid_parent` — недопустимое место: например, заголовок к графику не в строке или строка не в той вкладке.
- `width`, `height` — размер вне границ. `row_overflow` — сумма ширин строки больше 12. Уменьшите ширину соседей в том же пакете.
- `broken_layout` — операция нарушила структуру раскладки.
- `layout_limit` — раскладка превысила предел числа элементов или глубины.
- `version_required` — нет `version` в записи без `dryRun`.
- `no_changes` — пакет ничего не меняет.

### Конфликт версии

`VERSION_CONFLICT`: отчёт изменился после вашего чтения. В `data` — `reason` и `version`.
- `stale` — версия устарела, `version` — текущая версия отчёта.
- `busy` — отчёт в эту минуту записывает другой вызов.

Перечитайте раскладку, сравните с тем, что видели, и соберите пакет заново по свежему ответу. Не отправляйте прежний пакет с новой версией вслепую: идентификаторы и места могли измениться. Если отчёт поменял человек, покажите пользователю, что изменилось, и согласуйте продолжение.

### Отчёт и доступ

- `PUBLISHED_REPORT` — отчёт опубликован, а записать раскладку можно только в черновик. Чтение и `dryRun` работают. Сделайте копию-черновик методом `biconnector.builder.dashboard.copy` и правьте её. В MCP копии нет: попросите пользователя скопировать отчёт или, с его отдельного согласия, снимите публикацию через `unpublish_dashboard`.
- `NOT_CUSTOM` — отчёт системный или из Маркета. Работайте с копией.
- `NOT_FOUND` — отчёта нет.
- `ACCESS_DENIED` — нет права на просмотр или редактирование отчёта. Попросите пользователя запросить право; сами права не меняйте.
- `FEATURE_DISABLED` — BI Конструктор выключен на тарифе.

### Пределы и структура

`DOMAIN_RULE`:
- в `data` есть `limit` и `value` — превышен предел: размер исходной раскладки, ответа или записи, число элементов или глубина вложенности. Отчёт слишком большой для пакета: сообщите пользователю.
- `rule: broken_layout` и `problems` — структура раскладки отчёта нарушена, список строк вида `<код>:<componentId>`. Запись запрещена. Сообщите пользователю, что раскладку нужно поправить в BI Конструкторе.
- `rule: broken_source` — данные раскладки отчёта не читаются: JSON раскладки битый или не объект. Запись невозможна. Сообщите пользователю.
- `rule: incomplete_layout` — к отчёту привязан график, которого нет в раскладке. Пакет и `dryRun` отказывают до записи; автоматической починки нет. Черновик можно пересобрать через `set_dashboard_content` или `biconnector.builder.dashboard.content.set` с полным списком графиков, только по явному согласию пользователя: это полная замена содержимого. Опубликованный отчёт пользователь открывает и сохраняет в BI Конструкторе. Затем перечитайте раскладку.

### Сбои BI

- `BI_UNAVAILABLE` с `reason: write_unknown` — неизвестно, записался ли пакет. Не повторяйте пакет: перечитайте раскладку. Версия равна предсказанной — пакет записан; равна прежней — повторите пакет с этой версией.
- `BI_UNAVAILABLE` с `reason: ai_tools_disabled` — инструменты ИИ BI выключены на портале. Повтор не поможет.
- `BI_UNAVAILABLE` с `reason: chart_membership_unknown` — BI не подтвердил, какие графики привязаны к отчёту. Пакет не применён. Не повторяйте его вслепую: перечитайте раскладку. Если в `warnings` снова `chart_membership_unknown`, раскладку не записывайте и сообщите пользователю, что состав отчёта сейчас не проверить.
- Иначе `BI_UNAVAILABLE` — BI не ответил или отчёт готовится. Повторите позже.
- `RATE_LIMIT_EXCEEDED` — превышен лимит вызовов. Повторите через `retryAfter` секунд.';


$MESS['BICONNECTOR_AGENT_GUIDE_REF_PLACEMENT_1'] = '## Группы и области видимости отчёта

### `get_dashboard_placement`
**Назначение.** Прочитать группы и области видимости отчёта от имени текущего пользователя.
**Параметры.** Обязательный `dashboardId` — положительный ID отчёта. Необязательный `contextGroupId` — положительный ID контекста; в чтении размещения он не меняет проверку просмотра отчёта.
**Результат.** `dashboardId`, `groups: [{id, name, type}]`, `scopes: [{code, name}]`. Возвращаются только доступные пользователю группы и области. Нельзя считать отсутствие скрытой связи разрешением удалить её.
**Ошибки.** `NOT_FOUND`, `ACCESS_DENIED`, `INVALID_ARGUMENT`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `RATE_LIMIT_EXCEEDED`.

### `list_dashboard_placement_options`
**Назначение.** Получить варианты размещения отчёта и разрешённые действия перед изменением.
**Параметры.** Обязательный `dashboardId`; необязательный `contextGroupId`, оба — положительные ID.
**Результат.** `dashboardId`, `groups` с `id`, `name`, `type`, `selectable`, `readonly`, `groupScopes`, каталог `scopes`, `selectedGroupIds`, `canClearGroups`, `canModify`, `canModifyScopes`, `published`. Выбираемая группа должна допускать сохранение по правилам интерфейса. Для старых типов отчётов прежние связи могут отображаться как неизменяемые метки. Каталог явного выбора областей доступен только в контексте группы, уже связанной с отчётом, с правом менять области. Если операция группы разрешена, но просмотр отчёта запрещён, ответ содержит только `dashboardId`; это не запрещает разрешённое изменение из группы. В полном ответе `canModify: true` означает доступ к операции. Если `canClearGroups: true`, у старых типов отчётов каталог и `selectedGroupIds` содержат только группы с правом просмотра.
**Ошибки.** `NOT_FOUND`, `ACCESS_DENIED`, `INVALID_ARGUMENT`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `RATE_LIMIT_EXCEEDED`.

### `set_dashboard_placement`
**Назначение.** Изменить группы или области видимости по тем же правам, что и интерфейс. Инструмент не создаёт и не публикует отчёт.
**Параметры.** Обязательный `dashboardId`. Передай хотя бы одно изменение:
- `groupIds: [id, ...]` задаёт полный выбранный набор групп;
- `membership: {groupId, action: "add" | "remove"}` меняет одну связь. Вместе с `groupIds` запрещён;
- `scopeSelection: {mode: "groups"}` пересчитывает области по группам с правилами приобретения, сохранения и освобождения областей интерфейса;
- `scopeSelection: {mode: "explicit", groupId, codes: [code, ...]}` задаёт области явно. Контекстная группа должна быть связана с отчётом до операции. Добавить её этой же командой для получения права нельзя.
Необязательный `confirm` — boolean. Пропуск поля изменения сохраняет его прежнее состояние буквально; `[]` означает явный пустой набор, если интерфейс разрешает очистку. `null` запрещён. Не передавай поля другого режима `scopeSelection`. Новые явные коды выбирай только из доступного каталога. `tasks_efficiency` и `tasks_flows` при явной записи нормализуются в `tasks`.
**Результат.** При `confirm: false` или без `confirm` возвращаются `requiresConfirmation: true`, `action`, `id`, безопасный `diff` и `confirmHint`; записи нет. Покажи пользователю план и запроси подтверждение. После согласия повтори команду с `confirm: true`: права и состояние проверяются заново. Успех возвращает фактические доступные группы и области с `dashboardId` и `changed`. Без права просмотра или при недоступном чтении после сохранения возвращаются только `dashboardId` и подтверждённый `changed`. Повтор применимого явного набора даёт `changed: false`. Повтор удаления уже отсутствующей связи отклоняется с `DOMAIN_RULE`.
**Ошибки.** Ошибки чтения выше и `DOMAIN_RULE` с безопасным предложением. Если изменение групп требует решения об областях, изучи предложение и выбери `scopeSelection`; не повторяй команду вслепую. Скрытые прежние связи сохраняются сервером. В режиме `explicit` нельзя снять обязательную область оставшейся группы; скрытый новый код нельзя угадать и передать явно — используй режим `groups`. Устаревшие области очищаются только при явной записи. Значения URL-параметров не изменяются.

### Цель «создай отчёт и выведи его в CRM»
Создай отчёт обычным инструментом, сохрани его ID. Прочитай размещение и варианты. Найди доступную группу и область CRM по полученному каталогу, не угадывай ID или код. Подготовь изменение через `set_dashboard_placement`, покажи план, затем примени после подтверждения. Для добавления нужны просмотр отчёта и тарифное разрешение; удаление существующей связи и явные области из группы могут быть разрешены без просмотра отчёта. Общий доступ BI, лицензия и права группы проверяются штатно. Доступ агента не шире доступа пользователя. Публикация, переименование, удаление и создание без явно заданной группы работают прежним образом.';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_PLACEMENT_2'] = '## Группы и области видимости отчёта

### `biconnector.builder.dashboard.placement.get`
**Назначение.** Прочитать размещение отчёта от имени вызывающего пользователя.
**Параметры.** `dashboardId` — обязательный положительный ID отчёта; `contextGroupId` — необязательный положительный ID контекстной группы. Метод игнорирует этот контекст: право просмотра отчёта обязательно независимо от него.
**Результат.** `dashboardId`, `groups: [{id, name, type}]`, `scopes: [{code, name}]`; только доступные пользователю данные.
**Ошибки.** `NOT_FOUND`, `ACCESS_DENIED`, `INVALID_ARGUMENT`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dashboard.placement.options`
**Назначение.** Получить доступные варианты размещения и возможности изменения по правилам интерфейса.
**Параметры.** Обязательный `dashboardId`, необязательный `contextGroupId`, оба — положительные ID.
**Результат.** `dashboardId`, `groups` с полями `id`, `name`, `type`, `selectable`, `readonly`, `groupScopes`, каталог `scopes`, `selectedGroupIds`, `canClearGroups`, `canModify`, `canModifyScopes`, `published`. Каталог явных областей возвращается только в контексте группы, уже связанной с отчётом, с правом менять области. Для разрешённой операции из группы без просмотра отчёта ответ ограничен `{dashboardId}`. Этот ответ не запрещает разрешённую запись из группы. В полном ответе `canModify: true` означает доступ к операции. Если `canClearGroups: true`, у старых типов отчётов каталог и `selectedGroupIds` содержат только группы с правом просмотра.
**Ошибки.** `NOT_FOUND`, `ACCESS_DENIED`, `INVALID_ARGUMENT`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dashboard.placement.update`
**Назначение.** Сохранить размещение. В отличие от MCP, REST выполняет запись сразу, параметра `confirm` нет.
**Параметры.** Обязательный `dashboardId` и хотя бы одно поле изменения:
- `groupIds: [id, ...]` — полный выбранный набор групп;
- `membership: {groupId, action: "add" | "remove"}` — одна связь, несовместим с `groupIds`;
- `scopeSelection: {mode: "groups"}` — области по правилам групп;
- `scopeSelection: {mode: "explicit", groupId, codes: [code, ...]}` — явные области в группе, связанной с отчётом до вызова.
Пропущенное поле изменения сохраняется буквально. Пустой массив — явная очистка, если она разрешена интерфейсом; `null` запрещён. Режимы `scopeSelection` не смешиваются. Новые явные коды должны быть доступны пользователю; `tasks_efficiency` и `tasks_flows` нормализуются в `tasks` только при явной записи.
**Результат.** `dashboardId`, подтверждённый `changed` и фактические доступные `groups`/`scopes`. После успешной записи без права просмотра или при отказе чтения ответ содержит только `dashboardId` и `changed`. Повтор применимого явного набора даёт `changed: false`; повтор удаления уже отсутствующей связи отклоняется с `DOMAIN_RULE`.
**Ошибки.** `NOT_FOUND`, `ACCESS_DENIED`, `INVALID_ARGUMENT`, `DOMAIN_RULE`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `RATE_LIMIT_EXCEEDED`. У `DOMAIN_RULE` публичные данные могут содержать только безопасные `dashboardId`, `changed`, `groupIds`, `scopeCodes`. Если изменение групп требует выбора областей, используй безопасное предложение для следующей команды с явным `scopeSelection`. Не извлекай скрытые данные из отсутствующих полей.

Права совпадают с интерфейсом: форма отчёта проверяет изменение CUSTOM или настройки старого типа; контекст группы — управление разделом и просмотр группы. Добавление отдельно требует просмотр отчёта и тариф; удаление существующей связи и явные области из группы не требуют дополнительного просмотра отчёта. Скрытые прежние связи сохраняются. В режиме `explicit` обязательные области связанных групп нельзя убрать; новые скрытые коды нельзя передавать явно, для производных областей используй `mode: "groups"`. Устаревшие области очищаются при явной записи; значения URL-параметров сохраняются. Для цели CRM сначала получи варианты, затем используй доступную группу и область из ответа. Старые методы создания, переименования, публикации и удаления не изменены.';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_PLACEMENT_TITLE'] = 'Группы и области видимости отчёта';
