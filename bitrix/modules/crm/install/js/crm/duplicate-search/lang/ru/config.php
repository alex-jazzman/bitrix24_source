<?php

// Shared identity: both sliders below (rule editor, result screen) are surfaces of the same
// on-demand tool, distinct from the automatic duplicate check that runs on card save.
$MESS['CRM_DUPLICATE_SEARCH_SLIDER_TITLE'] = 'Поиск дубликатов';

// Phase 2: rule editor. Server error text still comes from the response — the phrases below are
// only what the interface says on its own: field list, strictness levels and examples, hints,
// template bar, start button.

$MESS['CRM_DUPLICATE_SEARCH_STRICTNESS_EXACT'] = 'точное совпадение';
$MESS['CRM_DUPLICATE_SEARCH_STRICTNESS_EXACT_EXAMPLE'] = 'Совпадают только полностью одинаковые значения, буква в букву, без всяких скидок: «Иванов» и «иванов» — разные значения из-за регистра, «ООО „Ромашка“» и «ООО Ромашка» — разные значения из-за кавычек';
$MESS['CRM_DUPLICATE_SEARCH_STRICTNESS_NORMALIZED'] = 'без учёта оформления';
$MESS['CRM_DUPLICATE_SEARCH_STRICTNESS_NORMALIZED_EXAMPLE'] = 'Совпадают значения, различающиеся только оформлением — регистром букв, «ё» и «е», знаками препинания и лишними пробелами: «+7 (495) 123-45-67» и «84951234567» — один и тот же номер, «ООО „Ромашка“» и «ООО Ромашка» — одна и та же компания';
$MESS['CRM_DUPLICATE_SEARCH_STRICTNESS_PARTIAL'] = 'по части значения';
$MESS['CRM_DUPLICATE_SEARCH_STRICTNESS_PARTIAL_EXAMPLE'] = 'Совпадает, если одно значение целиком — это начало другого: «Иванов Иван» находится в начале «Иванов Иван Петрович», а «Иван Иванов» — нет, хотя все те же слова';
$MESS['CRM_DUPLICATE_SEARCH_STRICTNESS_TYPO'] = 'с опечатками';
$MESS['CRM_DUPLICATE_SEARCH_STRICTNESS_TYPO_EXAMPLE'] = 'Совпадают значения с опечаткой в любом месте — переставленными буквами, пропущенной, лишней или заменённой: «Иванов» и «Ивнаов», «Иванов» и «Иваов», «Иванов» и «Тванов» совпадут. Допуск растёт с длиной: примерно одна опечатка на каждые шесть знаков. В «Иванов» вторая опечатка уже разводит записи, а в длинном значении укладывается и различие в несколько знаков';

$MESS['CRM_DUPLICATE_SEARCH_HINT_EMPTY_FIELD'] = 'Записи с незаполненным полем этим правилом не проверяются; два пустых значения совпадением не считаются';
$MESS['CRM_DUPLICATE_SEARCH_HINT_LOW_CARDINALITY'] = 'Поле принимает мало разных значений — совпадений будет много, и большинство из них дубликатами не окажется';
$MESS['CRM_DUPLICATE_SEARCH_HINT_TYPO_LIMIT'] = 'Допуск зависит от длины значения — примерно одна опечатка на каждые шесть знаков, в любом месте, включая первую букву. У длинных значений допуск больше: если в поле есть номер или код, записи с разными номерами могут попасть в одну группу';

$MESS['CRM_DUPLICATE_SEARCH_RULE_FIELD_SEARCH_PLACEHOLDER'] = 'Поиск поля';
$MESS['CRM_DUPLICATE_SEARCH_RULE_FIELD_EMPTY'] = 'Ничего не найдено';
$MESS['CRM_DUPLICATE_SEARCH_RULE_FIELD_CATALOG_EMPTY'] = 'Нет доступных полей для поиска дубликатов';
$MESS['CRM_DUPLICATE_SEARCH_RULE_FIELD_RETRY'] = 'Повторить';
$MESS['CRM_DUPLICATE_SEARCH_RULE_FIELD_MULTIPLE_HINT'] = 'У поля бывает несколько значений — совпадение засчитывается по любому из них';
$MESS['CRM_DUPLICATE_SEARCH_RULE_FIELD_MISSING'] = 'Поле «#FIELD_ID#» недоступно для поиска дубликатов. Уберите это условие';



$MESS['CRM_DUPLICATE_SEARCH_RULE_SET_INTRO'] = 'Карточка попадёт в дубликаты, если сработает любой из наборов';
$MESS['CRM_DUPLICATE_SEARCH_RULE_SET_NUMBER'] = 'Набор #NUMBER#';
$MESS['CRM_DUPLICATE_SEARCH_RULE_SET_HEAD_ONE'] = 'Совпадает это поле';
$MESS['CRM_DUPLICATE_SEARCH_RULE_SET_HEAD_TWO'] = 'Совпадают оба поля';
$MESS['CRM_DUPLICATE_SEARCH_RULE_SET_HEAD_MANY'] = 'Совпадают все выбранные поля';
$MESS['CRM_DUPLICATE_SEARCH_RULE_SET_OR'] = 'или';
$MESS['CRM_DUPLICATE_SEARCH_RULE_SET_ADD'] = 'Добавить набор';
$MESS['CRM_DUPLICATE_SEARCH_RULE_SET_PENDING'] = 'Выберите поле слева — оно попадёт в новый набор';
$MESS['CRM_DUPLICATE_SEARCH_RULE_SET_PENDING_CANCEL'] = 'Отменить';
$MESS['CRM_DUPLICATE_SEARCH_RULE_CONDITION_SPLIT'] = 'Начать новый набор отсюда';
$MESS['CRM_DUPLICATE_SEARCH_RULE_CONDITION_MERGE'] = 'Объединить с предыдущим набором';

$MESS['CRM_DUPLICATE_SEARCH_STRICTNESS_CHANGE'] = 'Изменить уровень совпадения';
$MESS['CRM_DUPLICATE_SEARCH_STRICTNESS_FIXED'] = 'Уровень закреплён';
$MESS['CRM_DUPLICATE_SEARCH_STRICTNESS_FIXED_CONTACT'] = 'Телефон и почта сравниваются по приведённому значению: у номера отбрасываются скобки, плюс и разделители. Уровень закреплён намеренно — точное совпадение развело бы «+7 (495) 123-45-67» и «84951234567», а допуск опечаток свёл бы два разных номера';
$MESS['CRM_DUPLICATE_SEARCH_STRICTNESS_FIXED_LINK'] = 'Записи сравниваются по самой связи: либо она ведёт к одному и тому же элементу, либо нет. Похожие названия связанных элементов совпадением не считаются — это разные элементы';
$MESS['CRM_DUPLICATE_SEARCH_STRICTNESS_FIXED_REQUISITE'] = 'Реквизиты сравниваются без учёта оформления: пробелы и знаки внутри номера не считаются различием. Опечатка же в реквизите — это почти всегда другой реквизит, а не тот же самый';
$MESS['CRM_DUPLICATE_SEARCH_STRICTNESS_FIXED_LIST'] = 'У поля короткий список готовых значений: они либо совпадают целиком, либо это разные значения — промежуточных уровней здесь не бывает';

$MESS['CRM_DUPLICATE_SEARCH_RULE_NO_CONDITIONS'] = 'Выберите поля слева, чтобы собрать правило поиска дублей';
$MESS['CRM_DUPLICATE_SEARCH_RULE_START_BUTTON'] = 'Найти дубликаты';
$MESS['CRM_DUPLICATE_SEARCH_RULE_START_HINT_EMPTY'] = 'Выберите хотя бы одно поле';
$MESS['CRM_DUPLICATE_SEARCH_RULE_AUTO_MERGE'] = 'Автоматически объединять найденные дубликаты';

$MESS['CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_SELECT'] = 'Шаблоны';
$MESS['CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_EMPTY'] = 'Личных шаблонов пока нет';
$MESS['CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_NOT_APPLICABLE'] = 'Недоступен: в типе больше нет полей — #FIELDS#';
$MESS['CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_DELETE'] = 'Удалить шаблон';
$MESS['CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_TITLE_PLACEHOLDER'] = 'Название шаблона';
$MESS['CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_SAVE'] = 'Сохранить как шаблон';
$MESS['CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_REPLACE_TITLE'] = 'Заменить текущее правило?';
$MESS['CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_REPLACE_TEXT'] = 'Собранное правило будет заменено условиями выбранного шаблона';
$MESS['CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_REPLACE_CONFIRM'] = 'Заменить';
$MESS['CRM_DUPLICATE_SEARCH_RULE_TEMPLATE_REPLACE_CANCEL'] = 'Отмена';

// Phase 3: run progress panel.

$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_STATE_WAITING'] = 'Поиск запущен';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_STATE_COLLECTING_KEYS'] = 'Идёт поиск';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_STATE_GROUPING'] = 'Собираем группы';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_STATE_DEFERRED'] = 'Поиск приостановлен: нет доступа';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_STATE_STOPPING'] = 'Останавливаем';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_STATE_STOPPED'] = 'Поиск остановлен';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_STATE_DONE'] = 'Поиск завершён';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_STATE_FAILED'] = 'Поиск не завершён';

$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_PROCESSED_OF_TOTAL'] = 'обработано #PROCESSED# из #TOTAL#';

$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_RESULT_LINK'] = 'Открыть результат';

$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_UNAVAILABLE'] = 'Состояние прогона недоступно';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_UNAVAILABLE_RETRY'] = 'Повторить';

$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_CLOSE_BUTTON'] = 'Закрыть';

$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_STOP_BUTTON'] = 'Остановить';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_STOP_CONFIRM_TITLE'] = 'Остановить поиск дубликатов?';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_STOP_CONFIRM_TEXT'] = 'Найденные группы сохранятся, незавершённая часть поиска — нет.';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_STOP_CONFIRM_YES'] = 'Остановить';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_STOP_CONFIRM_CANCEL'] = 'Отмена';

$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_STALLED_ALERT'] = 'Поиск не продвигается: возможно, фоновые задания портала не выполняются. Вы можете остановить прогон.';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_STALLED_ALERT_STOPPING'] = 'Остановка ждёт выполнения фонового задания и может занять время.';

$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_ERROR_PASS_FAILED'] = 'Последний проход завершился с ошибкой, поиск продолжит его на следующем проходе';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_ERROR_ACCESS_DENIED'] = 'Последний проход не смог проверить часть записей из-за нехватки прав доступа';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_ERROR_STALLED'] = 'Последний проход прерван по тайм-ауту';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_ERROR_GENERIC'] = 'Последний проход поиска завершился с ошибкой';

$MESS['CRM_DUPLICATE_SEARCH_ERROR_TRANSPORT'] = 'Не удалось выполнить запрос. Проверьте подключение к интернету и повторите попытку';

$MESS['CRM_DUPLICATE_SEARCH_NOTIFICATION_FINISHED'] = 'Поиск дубликатов завершён';

// Phase 4: result screen.

$MESS['CRM_DUPLICATE_SEARCH_RESULT_ERROR_RETRY'] = 'Повторить';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_EXPIRED'] = 'Результат больше не хранится, запустите поиск заново';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_RESTART_BTN'] = 'Искать заново';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_TOTAL_GROUPS'] = 'Найдено групп: #COUNT#';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_EMPTY'] = 'Дубликаты не найдены';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_MORE_BTN'] = 'Показать ещё';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_STALE_HINT'] = 'Результат устарел. Обновите группу, чтобы увидеть актуальный состав.';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_REFRESH'] = 'Обновить группу';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_REFRESH_FAILED'] = 'Не удалось обновить группу. В сохранённом результате возможны частичные изменения. Повторите обновление.';

$MESS['CRM_DUPLICATE_SEARCH_RESULT_MATCH_HIDDEN'] = 'Скрыто настройками прав';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_MATCH_NORMALIZED'] = 'Совпало после преобразования: «#VALUE#»';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_GROUP_HINT'] = 'Записи в группе связаны попарными совпадениями: две записи могли попасть сюда через общего „соседа“ и между собой не сравнивались';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_GROUP_SHOWN'] = 'показано #SHOWN# из #TOTAL#';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_GROUP_MORE_BTN'] = 'Показать ещё';

$MESS['CRM_DUPLICATE_SEARCH_RESULT_MERGE_BTN'] = 'Объединить';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_MERGE_HINT_MIN'] = 'Отметьте минимум две записи, чтобы их объединить';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_MERGE_LIMIT_HINT'] = 'За один раз можно объединить не более #LIMIT# записей. Остальные останутся в группе — объедините их следующим действием';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_MERGE_BUSY_HINT'] = 'В этом списке уже идёт объединение другой группы. Дождитесь его завершения и повторите';

// Which record survives the merge, and why. The wording compares the winner with its closest
// competitor, because that is exactly what the server compared (SuccessorPicker::decisiveReason):
// only "fullness" is a superlative over the whole group.

$MESS['CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_NOTE'] = 'Останется после объединения: #REASON#';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_PROPOSAL'] = 'Предлагаем оставить эту карточку: #REASON#';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_REASON_FULLNESS'] = 'в ней заполнено больше всего полей — при объединении потеряется меньше сведений';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_REASON_HISTORY'] = 'полей заполнено столько же, сколько у ближайшей карточки, но записей в ленте у этой больше';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_REASON_FRESHNESS'] = 'заполненность и число записей в ленте те же, что у ближайшей карточки, но эту изменяли позже';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_REASON_AGE'] = 'от ближайшей карточки её не отличают ни заполненность, ни лента, ни дата изменения — а заведена она раньше';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_REASON_MANUAL'] = 'вы выбрали эту карточку';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_REASON_FALLBACK'] = 'предложенная карточка не участвует в этом объединении, поэтому останется первая из отмеченных';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_PICK_BTN'] = 'Оставить эту';

// Reached only on a broken contract — a successorReason outside the four documented values. Kept so
// the note states the outcome without inventing a cause; not dead, despite what `loc:unused` sees.
$MESS['CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_NOTE_PLAIN'] = 'Останется после объединения';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_SUCCESSOR_PROPOSAL_PLAIN'] = 'Предлагаем оставить эту карточку';

// Only what merging verifiably moves. TimelineBindingTable::rebind() is called for six entry types
// and filters by that list, so the rest of the donor's timeline stays behind. "Записи о создании" are
// not on this list either, despite CreationEntry::rebind() being one of the six: rebind() drops the
// entries associated with the donor itself (timelinebinding.php:320-328), and the donor's own
// "карточка создана" is exactly such an entry. Mark, log message and AI entries do travel but are not
// named — a note nobody can check against their own timeline is worse than a shorter true one.
$MESS['CRM_DUPLICATE_SEARCH_RESULT_MERGE_TIMELINE_NOTE'] = 'Дела, звонки и комментарии из остальных отмеченных карточек перейдут в ту, что останется';

$MESS['CRM_DUPLICATE_SEARCH_RESULT_DISMISS_BTN'] = 'Не дубль';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_DISMISS_HINT'] = 'Запись будет исключена из результатов и будущих поисков дублей этого типа для всех сотрудников. Существующий контроль дублей не изменится';

$MESS['CRM_DUPLICATE_SEARCH_RESULT_SKIPPED_BUCKETS'] = 'Часть совпадений не проверялась: по некоторым значениям набралось слишком много похожих записей. Попробуйте сузить правило — добавить поле или повысить строгость';

// Field compare panel: show every field of the shown records side by side, not only the ones the
// group matched on, so merging can be decided right here.

$MESS['CRM_DUPLICATE_SEARCH_RESULT_COMPARE_BTN'] = 'Сравнить';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_COMPARE_HIDE_BTN'] = 'Скрыть сравнение';

$MESS['CRM_DUPLICATE_SEARCH_RESULT_COMPARE_FILTER_DIFF'] = 'Только отличия (#COUNT#)';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_COMPARE_FILTER_ALL'] = 'Все поля (#COUNT#)';

$MESS['CRM_DUPLICATE_SEARCH_RESULT_COMPARE_NO_DIFF'] = 'По показанным полям отличий нет. Переключите на «Все поля», чтобы увидеть совпадающие значения';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_COMPARE_EMPTY'] = 'Нет полей для сравнения';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_COMPARE_VALUE_EMPTY'] = '—';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_FOUND_GROUPS_PLURAL_0'] = 'Найдена #COUNT# группа';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_FOUND_GROUPS_PLURAL_1'] = 'Найдены #COUNT# группы';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_FOUND_GROUPS_PLURAL_2'] = 'Найдено #COUNT# групп';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_PROCESSED_BUCKETS_OF_TOTAL_PLURAL_0'] = 'Обработано #PROCESSED# из #TOTAL# сегмента поиска';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_PROCESSED_BUCKETS_OF_TOTAL_PLURAL_1'] = 'Обработано #PROCESSED# из #TOTAL# сегментов поиска';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_PROCESSED_BUCKETS_OF_TOTAL_PLURAL_2'] = 'Обработано #PROCESSED# из #TOTAL# сегментов поиска';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_PROCESSED_MERGE_GROUPS_OF_TOTAL_PLURAL_0'] = 'Обработано #PROCESSED# из #TOTAL# группы';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_PROCESSED_MERGE_GROUPS_OF_TOTAL_PLURAL_1'] = 'Обработано #PROCESSED# из #TOTAL# групп';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_PROCESSED_MERGE_GROUPS_OF_TOTAL_PLURAL_2'] = 'Обработано #PROCESSED# из #TOTAL# групп';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_STATE_AUTO_MERGING'] = 'Объединяем дубликаты';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_STATE_DONE_INCOMPLETE'] = 'Поиск завершён не полностью';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_STATE_PREPARING'] = 'Подготавливаем поиск';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_TOTAL_ENTITIES_PLURAL_0'] = 'Объём выборки: #TOTAL# запись';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_TOTAL_ENTITIES_PLURAL_1'] = 'Объём выборки: #TOTAL# записи';
$MESS['CRM_DUPLICATE_SEARCH_PROGRESS_TOTAL_ENTITIES_PLURAL_2'] = 'Объём выборки: #TOTAL# записей';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_COMPARE_LIMIT_EXCEEDED'] = 'Сравнение доступно не более чем для #LIMIT# записей одновременно, сейчас показано #SHOWN#. Сравните часть записей или сначала объедините часть группы';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_EMPTY_INCOMPLETE'] = 'Часть записей не проверена полностью. В выборке могут быть дубликаты, которых нет в результатах.';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_INCOMPLETE'] = 'Часть записей не проверена полностью. Найденные группы можно объединить вручную, затем запустить новый поиск.';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_NEXT_BTN'] = 'Вперёд';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_PREVIOUS_BTN'] = 'Назад';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_REFRESH_LIMIT_EXCEEDED'] = 'Группа слишком большая для обновления. Вы можете отмечать записи как «не дубль» или запустить поиск заново.';
$MESS['CRM_DUPLICATE_SEARCH_RULE_CONDITION_LIMIT_EXCEEDED'] = 'Чтобы запустить поиск или сохранить шаблон, удалите лишние условия. Максимум — #LIMIT#.';
$MESS['CRM_DUPLICATE_SEARCH_RULE_CONDITION_LIMIT_REACHED'] = 'Можно добавить не более #LIMIT# условий';
$MESS['CRM_DUPLICATE_SEARCH_RULE_CONDITION_REMOVE'] = 'Убрать условие';
$MESS['CRM_DUPLICATE_SEARCH_RULE_RESET'] = 'Сбросить к умолчанию';

// Exclusions management.
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_ENTRY'] = 'Исключения из поиска (#COUNT#)';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_TITLE'] = 'Исключения из поиска дублей';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_HINT'] = 'Удалённые из поиска записи можно вернуть. Сохранённые результаты поиска не изменятся.';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_ID_FILTER'] = 'ID записи';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_NAME_FILTER'] = 'Название';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_APPLY'] = 'Применить';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_RESET'] = 'Сбросить';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_SORT'] = 'Сортировка';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_SORT_ID_ASC'] = 'Сначала старые ID';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_SORT_ID_DESC'] = 'Сначала новые ID';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_SORT_NAME_ASC'] = 'По названию: А–Я';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_SORT_NAME_DESC'] = 'По названию: Я–А';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_PAGE_SIZE'] = 'Записей на странице';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_SELECT_PAGE'] = 'Выбрать записи на странице';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_SELECT_ALL'] = 'Выбрать все по фильтру';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_SELECTED_COUNT'] = 'Выбрано: #COUNT#';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_RESTORE'] = 'Вернуть в поиск';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_RESTORED'] = 'Запись возвращена в поиск';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_CONFIRM_ALL_TITLE'] = 'Вернуть все записи?';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_CONFIRM_ALL_TEXT'] = 'Будут возвращены #COUNT# записей, подходящих под фильтр. Их текущий состав может измениться до завершения.';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_CONFIRM'] = 'Продолжить';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_CANCEL'] = 'Отмена';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_PROGRESS'] = 'Обработано: #SUCCEEDED#; ошибки: #FAILED#; не обработано: около #UNPROCESSED#';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_STOP'] = 'Остановить';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_STOPPING'] = 'Останавливаем…';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_SUMMARY_SUCCEEDED'] = 'Возвращено в поиск: #COUNT#';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_SUMMARY_FAILED'] = 'Не удалось вернуть: #COUNT#';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_SUMMARY_UNPROCESSED'] = 'Не обработано: около #COUNT#';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_SUMMARY_ESTIMATE'] = 'Оценка: набор записей мог измениться во время обработки.';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_EMPTY'] = 'Исключений нет';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_EMPTY_TITLE'] = 'Нет исключённых записей';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_EMPTY_HINT'] = 'Когда запись исключена из поиска дублей, она появится здесь.';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_NO_MATCH'] = 'По заданным условиям ничего не найдено';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_READ_FAILED'] = 'Не удалось загрузить исключения';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_RESTORE_FAILED'] = 'Не удалось вернуть запись в поиск';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_RETRY'] = 'Повторить';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_INVALID_ID'] = 'Введите корректный ID записи';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_LOADING'] = 'Загружаем…';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_LOAD_MORE'] = 'Показать ещё';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_RESET_FILTER'] = 'Сбросить фильтр';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_ARIA_REGION'] = 'Исключённые из поиска дублей записи';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_ARIA_ID_FILTER'] = 'Фильтр по ID записи';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_ARIA_NAME_FILTER'] = 'Фильтр по названию записи';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_ARIA_SELECT_ROW'] = 'Выбрать запись #TITLE#';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_ARIA_SELECT_PAGE'] = 'Выбрать все записи на странице';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_ARIA_STATUS'] = 'Состояние обработки исключений';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_ARIA_PAGE_SIZE'] = 'Количество записей на странице';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_ARIA_RESTORE_ROW'] = 'Вернуть запись «#TITLE#» в поиск';
$MESS['CRM_DUPLICATE_SEARCH_EXCLUSIONS_SELECTION_LIMIT'] = 'За один запуск можно выбрать не более 100 записей';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_AUTO_MERGE_DISABLED'] = 'Автообъединение выключено. Найденные группы можно объединить вручную';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_AUTO_MERGE_UNFINISHED'] = 'Не все группы удалось объединить автоматически. Оставшиеся группы можно объединить вручную';
$MESS['CRM_DUPLICATE_SEARCH_RESULT_MATCH_PARTIAL'] = 'Совпало по началу значения: «#VALUE#»';
