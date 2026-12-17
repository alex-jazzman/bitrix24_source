# Подключение BitrixGPT

[Общее подключение и параметры visualeditor](../../../../../docs/adapter-integration.md).

Страница подключает `visualeditor.editor` и `visualeditor.integration.bitrixgpt` в одном
браузерном контексте и сама выбирает обработчик запроса редактора.

```js
import { mount } from 'visualeditor.editor';
import { BitrixGptIntegration } from 'visualeditor.integration.bitrixgpt';

const integration = new BitrixGptIntegration({
	getChatIdForOpen: () => chatId,
	contextKey: { namespace: 'visualeditor', name: 'selection' },
});
const editor = mount(container, {
	adapterId,
	context,
	ai: {
		features: { requestTimeout: true },
		requestTimeoutMs: 30000,
		onTimeout: ({ cycleId }) => showAiTimeout(cycleId),
	},
	editorOptions: {
		siteUrl,
		onRequest: integration.onRequest,
	},
});
integration.setEditor(editor);
```

`getChatIdForOpen` возвращает положительный числовой ID выбранного или созданного чата.
Он нужен только при вызове `onRequest`: кнопка «Спросить ИИ» открывает чат и добавляет
запрос в черновик без отправки. Доступность кнопки определяет SDK через `editorOptions.features.aiChat`.

Перед отправкой сообщения в BitrixGPT интеграция всегда вызывает `editor.ai.prepare()`.
Подготовка сохраняет документ и начинает общий цикл ИИ. При отказе текст остаётся в черновике.
Интеграция публикует подготовленный `result.context`, удаляя `prompt` из копии снимка.
Ключ по умолчанию — `pageContext.custom.visualeditor.selection`; обе строки `contextKey` должны быть непустыми.
При `context: null` и уничтожении интеграции очищается только принадлежащая ей публикация.
Настройка выделения и общие параметры таймаута находятся в `MountOptions.ai`.

Интегратор сохраняет `editor.ai.activeCycleId` при запуске внешнего задания. После подтверждённого
окончания записи вызывает `editor.ai.finish(savedCycleId)` либо
`editor.ai.cancel(savedCycleId, { finished: true })`. Поздний ответ завершает только сохранённый ID
своего задания. Ответ чата, таймер и `integration.destroy()` сами цикл не завершают.
Если исход записи неизвестен, блокировка остаётся до явного восстановления.

Для регистрации внешнего шага истории нужен SDK с редакцией контракта 53 или новее.
Интегратор сохраняет `cycleId` и `meta` из успешного `editor.ai.prepare()` вместе со своим заданием.
Поле `meta` появляется, когда сервер вернул его при подтверждённом чтении подготовки. Проверяйте наличие поля
отдельно от его значения. При отсутствии поля используйте обычный `finish(cycleId)`.

Когда запись именно этой операции подтверждена, передайте стабильный ID шага и версию итоговых байтов:

```js
await editor.ai.finish(cycleId, {
	historyStep: { id: changeId, expectedVersion: confirmedVersion, label },
});
```

Берите `confirmedVersion` из подтверждения записи. Это первые 12 строчных шестнадцатеричных знаков SHA-1
от точных записанных байтов. `id` и необязательный `label` должны быть непустыми строками.
При повторе завершения используйте тот же шаг. Явный отказ SDK при первой регистрации позволяет исправить данные.
После `resume` и при отмене используется обычное завершение.

Включите историю в SDK и передайте обработчик через `editorOptions.externalHistory.execute` при монтировании.
Интегратор хранит точные снимки исходного и итогового HTML и выполняет запись нужного снимка при undo или redo.
Форма вызова обработчика и правила записи описаны в [контракте SDK, п. 2.2][sdk-contract].

После перезагрузки страницы интегратор сначала проверяет состояние внешнего задания.
Для продолжающегося задания `await editor.ai.resume({ requestTimeoutMs: remainingMs })`
восстанавливает блокировку и задаёт оставшееся время только текущему циклу.
При включённом `MountOptions.ai.features.requestTimeout` остаток должен быть конечным положительным числом;
при недопустимом значении промис отклоняется с `TypeError` до захвата блокировки.
Обработчик `onTimeout` берётся из настроек подключения. Выключенный таймаут вызов `resume` не включает.
Без параметра используется `MountOptions.ai.requestTimeoutMs`; следующие циклы сохраняют это значение по умолчанию.

При закрытии вызовите `await integration.destroy()` перед `editor.destroy()`.
Общий `mount` и `editor.ai` могут использоваться без BitrixGPT.

[sdk-contract]: https://git.bx/bitrix/sdk-sites/-/blob/78a2acd7715b08cf26ac9e7c5b3fcfcd267ac3c9/docs/contract/CONTRACT.md
