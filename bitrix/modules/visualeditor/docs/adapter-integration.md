# Интеграция visualeditor

1. **Сервер.** Реализуйте [`EditorAdapterInterface`][adapter]. `list` возвращает `paths` и `truncated`,
   `read` возвращает исходный HTML в `content`, `save` принимает `changeSet` с `path` и итоговым `content`.
   Методы возвращают `Bitrix\Main\Result`. Адаптер проверяет доступ и отвечает за запись.
   Зарегистрируйте его по ID через `registry.register` в событии `visualeditor:onRegisterEditorAdapters`.
2. **Клиент.** В `mount(container, options)` из [`visualeditor.editor`][client] передайте `adapterId`, `context`
   для адаптера и `editorOptions` с абсолютным `siteUrl` (с завершающим `/`) и стартовым файлом `entry`.
   Дождитесь `editor.ready`, при закрытии вызовите `editor.destroy()`.
3. **BitrixGPT (опционально).** Создайте `BitrixGptIntegration`, передайте её `onRequest` в `editorOptions.onRequest`
   и свяжите её с редактором через `setEditor`. Интеграция открывает чат и готовит контекст перед отправкой.
   После подтверждения записи вызовите `editor.ai.finish(cycleId)`. При завершении без записи используйте
   `editor.ai.cancel(cycleId, { finished: true })`. [Контракт BitrixGPT][gpt]

[`EditorUploadInterface`][upload] добавляет загрузку изображения и возвращает `ok`, `src` и `path`.
[`EditorCapabilitiesInterface`][capabilities] позволяет задать политику сохранения для документа.

## Флаги Ретуши

Передаются в `editorOptions.features`. `false` выключает флаг, отсутствие значения оставляет умолчание SDK.
Для включения `preview` нужен `true`. Фактические значения доступны в `features` результата `editor.getState()`.

| Флаг | Что меняет |
| --- | --- |
| `aiChat` | Кнопка «Спросить ИИ». Требует `selection`. |
| `slideNavigation` | Переход между слайдами. |
| `slideActions` | Копирование, удаление и порядок слайдов. Требует `slideNavigation` и `editorOptions.sourceGuard: true` при поддержке проверки исходника у хоста. |
| `selection` | Выделение элементов. |
| `about` | Сведения о Ретуши. Требует `chrome`. |
| `preview` | Предпросмотр. По умолчанию выключен. |
| `previewControls` | Кнопки предпросмотра. Требует `preview`. |
| `discoverFiles` | Список файлов через адаптер. При выключении передайте `editorOptions.pages`. |
| `filePicker` | Выбор файла. Требует `chrome`. |
| `history` | Отмена и повтор правок. |
| `chrome` | Панель инструментов и статус редактора. |

## Настройки visualeditor

- **Клиент.** `features.uploadMode` — `inline` (по умолчанию) или `file` (через адаптер).
  `ai.features.selectionContext` передаёт выделение (по умолчанию включён).
  `ai.features.requestTimeout` включает уведомление по таймауту (по умолчанию выключен),
  требует `ai.requestTimeoutMs` и `ai.onTimeout`. `ai.initialAdmission` откладывает доступ к документам до готовности хоста.
- **Сервер.** `verifyBaseVersion` включает сверку версий исходника и результата (по умолчанию `true`).
  `maxOps` ограничивает число операций за сохранение (целое от 1 до 500, по умолчанию 500).

[adapter]: ../lib/Public/Adapter/EditorAdapterInterface.php
[upload]: ../lib/Public/Adapter/EditorUploadInterface.php
[capabilities]: ../lib/Public/Adapter/EditorCapabilitiesInterface.php
[client]: ../install/js/visualeditor/editor/src/index.ts
[gpt]: ../install/js/visualeditor/integration/bitrixgpt/README.md
