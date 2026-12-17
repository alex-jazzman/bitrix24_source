<?php

$MESS['MAIL_CONFIG_FORM_EMAIL_LABEL'] = 'E-mail';
$MESS['MAIL_CONFIG_FORM_EMAIL_LABEL_PLACEHOLDER'] = 'info@example.com';
$MESS['MAIL_CONFIG_FORM_SERVER_LABEL'] = 'IMAP';
$MESS['MAIL_CONFIG_FORM_SERVER_LABEL_PLACEHOLDER'] = 'imap.example.com';
$MESS['MAIL_CONFIG_FORM_PORT_LABEL'] = 'Порт';
$MESS['MAIL_CONFIG_FORM_PORT_PLACEHOLDER'] = '993';
$MESS['MAIL_CONFIG_FORM_LOGIN_LABEL'] = 'Логин';
$MESS['MAIL_CONFIG_FORM_PASSWORD_LABEL'] = 'Пароль';

$MESS['MAIL_CONFIG_FORM_SMTP_TITLE'] = 'Настройки SMTP';
$MESS['MAIL_CONFIG_FORM_SMTP_SERVER_LABEL'] = 'SMTP-сервер';
$MESS['MAIL_CONFIG_FORM_SMTP_PORT_LABEL'] = 'Порт';
$MESS['MAIL_CONFIG_FORM_SMTP_LOGIN_LABEL'] = 'Логин';
$MESS['MAIL_CONFIG_FORM_SMTP_PASSWORD_LABEL'] = 'Пароль';
$MESS['MAIL_CONFIG_FORM_SMTP_LIMIT_LABEL'] = 'Ограничить количество отправляемых сообщений';
$MESS['MAIL_CONFIG_FORM_SMTP_UPLOAD_OUTGOING_LABEL'] = 'Сохранять копию отправленных писем на сервере';
$MESS['MAIL_CONFIG_FORM_SMTP_UPLOAD_OUTGOING_HINT'] = 'Если в ящике дублируются письма, которые вы отправляете через внешний SMTP, попробуйте отключить эту настройку';
$MESS['MAIL_CONFIG_FORM_SMTP_WARNING_ALERT'] = 'Будьте внимательны при настройке SMTP-сервера: если данные указаны неверно, письма могут не доходить до получателя';

$MESS['MAIL_CONFIG_FORM_MAILBOX_NAME_LABEL'] = 'Название ящика';
$MESS['MAIL_CONFIG_FORM_USE_SENDER_NAME_LABEL'] = 'Использовать одно имя отправителя для всех сотрудников с доступом к этому ящику';
$MESS['MAIL_CONFIG_FORM_SENDER_NAME_PLACEHOLDER'] = 'Имя отправителя';
$MESS['MAIL_CONFIG_FORM_LINK_LABEL'] = 'Адрес веб-интерфейса почтового сервера';
$MESS['MAIL_CONFIG_FORM_USE_SSL_LABEL'] = 'Использовать защищённое соединение';

$MESS['MAIL_CONFIG_FORM_ACCESS_LABEL'] = 'Доступ к почтовому ящику';
$MESS['MAIL_CONFIG_FORM_ACCESS_DESCRIPTION'] = 'Разрешите другим сотрудникам получать письма из этого ящика и отвечать на них. Добавьте нужных сотрудников и организуйте совместную работу с почтой, например, для отдела продаж или службы поддержки клиентов.';
$MESS['MAIL_CONFIG_FORM_ACCESS_OWNER_ONLY'] = 'Настраивать общий доступ к ящику может только его владелец. Чтобы открыть доступ коллегам, попросите владельца добавить вас в список сотрудников с доступом к этому ящику';
$MESS['MAIL_CONFIG_FORM_ACCESS_LIMIT_TITLE'] = 'Достигнут лимит ящиков с общим доступом';
$MESS['MAIL_CONFIG_FORM_ACCESS_LIMIT_HINT_PLURAL_0'] = 'На вашем тарифе можно подключить общий доступ только для #LIMIT# ящика. Сейчас все доступные ящики уже используются.

Чтобы добавить сотрудников к этому ящику, отключите общий доступ у другого ящика или перейдите на другой тариф.';
$MESS['MAIL_CONFIG_FORM_ACCESS_LIMIT_HINT_PLURAL_1'] = 'На вашем тарифе можно подключить общий доступ только для #LIMIT# ящиков. Сейчас все доступные ящики уже используются.

Чтобы добавить сотрудников к этому ящику, отключите общий доступ у другого ящика или перейдите на другой тариф.';
$MESS['MAIL_CONFIG_FORM_ACCESS_LIMIT_SAVE_ERROR'] = 'На вашем тарифе достигнут лимит ящиков с общим доступом. Попробуйте отключить общий доступ у другого ящика и сохранить настройки ещё раз';
$MESS['MAIL_CONFIG_FORM_OWNER_LABEL'] = 'Владелец ящика';
$MESS['MAIL_CONFIG_FORM_CONNECTION_REQUEST_OWNER_LABEL'] = 'Кому подключить';

$MESS['MAIL_CONFIG_FORM_OAUTH_CONNECT'] = 'Подключить через OAuth';
$MESS['MAIL_CONFIG_FORM_OAUTH_DISCONNECT'] = 'Отключить';

$MESS['MAIL_CONFIG_FORM_OAUTH_EMAIL_NEEDS_CONFIRMATION_HINT'] = 'OAuth-аккаунт не совпадает с адресом ящика, попробуйте ввести адрес вручную';
$MESS['MAIL_CONFIG_FORM_OAUTH_EMAIL_CHECKING'] = 'Проверяем подключение к ящику…';
$MESS['MAIL_CONFIG_FORM_OAUTH_EMAIL_CHECK_SUCCESS'] = 'Ящик подключён';
$MESS['MAIL_CONFIG_FORM_OAUTH_EMAIL_CHECK_ERROR'] = 'Не удалось подключиться к ящику с этим адресом, проверьте e-mail и попробуйте ещё раз';

$MESS['MAIL_CONFIG_FORM_UPN_LABEL'] = 'User Principal Name';
$MESS['MAIL_CONFIG_FORM_UPN_HINT'] = 'Если ваш логин SMTP отличается от e-mail — например, для Exchange или Office365';

$MESS['MAIL_CONFIG_FORM_SAVE_BUTTON'] = 'Сохранить';
$MESS['MAIL_CONFIG_FORM_CONNECT_BUTTON'] = 'Подключить';
$MESS['MAIL_CONFIG_FORM_DISCONNECT_BUTTON'] = 'Отключить ящик';
$MESS['MAIL_CONFIG_FORM_CANCEL_BUTTON'] = 'Отмена';

$MESS['MAIL_CONFIG_FORM_DELETE_CONFIRM_TITLE'] = 'Отключить этот ящик?';
$MESS['MAIL_CONFIG_FORM_DELETE_CONFIRM_OK'] = 'Отключить';

$MESS['MAIL_CONFIG_FORM_ERROR_INVALID_EMAIL'] = 'Укажите корректный e-mail';
$MESS['MAIL_CONFIG_FORM_ERROR_EMPTY_PASSWORD'] = 'Укажите пароль';
$MESS['MAIL_CONFIG_FORM_ERROR_EMPTY_LOGIN'] = 'Укажите логин';
$MESS['MAIL_CONFIG_FORM_ERROR_INVALID_SERVER'] = 'Некорректный адрес сервера';
$MESS['MAIL_CONFIG_FORM_ERROR_INVALID_PORT'] = 'Некорректный порт';
$MESS['MAIL_CONFIG_FORM_ERROR_INVALID_LINK'] = 'Некорректный адрес сайта почты';
$MESS['MAIL_CONFIG_FORM_ERROR_INVALID_SMTP_PASSWORD'] = 'Пароль SMTP содержит недопустимые символы';
$MESS['MAIL_CONFIG_FORM_ERROR_INVALID_SMTP_LIMIT'] = 'Ограничение должно быть числом больше ноля';
$MESS['MAIL_CONFIG_FORM_SYNC_FAILED_OAUTH_TOUR_TITLE'] = 'Не удалось подключиться через OAuth, попробуйте ещё раз немного позже';
$MESS['MAIL_CONFIG_FORM_SYNC_FAILED_OAUTH_TOUR_TEXT'] = 'Не удалось синхронизировать почту из-за некорректной авторизации. Попробуйте подключить ящик ещё раз и сохранить настройки';
$MESS['MAIL_CONFIG_FORM_SYNC_FAILED_PASSWORD_TOUR_TITLE'] = 'Не удалось подключиться к почтовому ящику, попробуйте ещё раз немного позже';
$MESS['MAIL_CONFIG_FORM_SYNC_FAILED_PASSWORD_TOUR_TEXT'] = 'Не удалось синхронизировать почту из-за некорректной авторизации. Проверьте логин и пароль почтового ящика и сохраните настройки';
$MESS['MAIL_CONFIG_FORM_PROVIDER_RESTRICTION_TITLE'] = 'Почтовый провайдер ограничил подключение к сторонним сервисам';
$MESS['MAIL_CONFIG_FORM_PROVIDER_RESTRICTION_TEXT_1'] = 'С июля 2026 года #PROVIDER# изменил условия работы с почтой через стандартные протоколы POP3/IMAP/SMTP — они используются для подключения почтовых ящиков к внешним сервисам, в том числе к Битрикс24.';
$MESS['MAIL_CONFIG_FORM_PROVIDER_RESTRICTION_TEXT_2'] = 'Это ограничение действует для всех сторонних сервисов. Если почтовый провайдер изменит условия подключения, Битрикс24 снова сможет работать с этим почтовым ящиком.';
$MESS['MAIL_CONFIG_FORM_PROVIDER_RESTRICTION_WHAT_TODO'] = 'Что можно сделать?';
$MESS['MAIL_CONFIG_FORM_PROVIDER_RESTRICTION_STEP_1'] = 'Уточните в службе поддержки #PROVIDER#, какие условия сейчас действуют для подключения сторонних сервисов.';
$MESS['MAIL_CONFIG_FORM_PROVIDER_RESTRICTION_STEP_2'] = 'Если почта нужна в Битрикс24 прямо сейчас, подключите почтовый ящик другого сервиса с поддержкой POP3/IMAP/SMTP.';
$MESS['MAIL_CONFIG_FORM_PROVIDER_RESTRICTION_NOTE'] = 'Мы уже изучаем альтернативные варианты подключения для работы с почтой #PROVIDER# в Битрикс24.';
$MESS['MAIL_CONFIG_FORM_PROVIDER_RESTRICTION_OK'] = 'Понятно';
$MESS['MAIL_CONFIG_FORM_PROVIDER_NAME_YANDEX'] = 'Яндекс';
$MESS['MAIL_CONFIG_FORM_PROVIDER_NAME_MAILRU'] = 'Mail.ru';
$MESS['MAIL_CONFIG_FORM_ERROR_GENERAL'] = 'Не удалось выполнить действие, попробуйте ещё раз немного позже';
$MESS['MAIL_CONFIG_FORM_ERROR_AJAX'] = 'Не удалось выполнить действие, проверьте доступ к интернету и попробуйте ещё раз';
$MESS['MAIL_CONFIG_FORM_ERROR_DETAILS'] = 'подробнее';
$MESS['MAIL_CONFIG_FORM_ERROR_FIND_MAILBOX'] = 'Показать ящик';

$MESS['MAIL_CONFIG_FORM_DIRS_LINK'] = 'Настроить папки для синхронизации';
$MESS['MAIL_CONFIG_FORM_EXTRA_PARAMS_LINK'] = 'Указать дополнительные параметры';
$MESS['MAIL_CONFIG_FORM_SELECTED_CLIENT_TITLE'] = 'Выбранный почтовый клиент';
$MESS['MAIL_CONFIG_FORM_LAST_CHECK_NO_DATA'] = 'Не удалось получить данные о ящике';
$MESS['MAIL_CONFIG_FORM_TIME_AGO_SECONDS_PLURAL_0'] = 'Последняя проверка #COUNT# секунду назад';
$MESS['MAIL_CONFIG_FORM_TIME_AGO_SECONDS_PLURAL_1'] = 'Последняя проверка #COUNT# секунды назад';
$MESS['MAIL_CONFIG_FORM_TIME_AGO_SECONDS_PLURAL_2'] = 'Последняя проверка #COUNT# секунд назад';
$MESS['MAIL_CONFIG_FORM_TIME_AGO_MINUTES_PLURAL_0'] = 'Последняя проверка #COUNT# минуту назад';
$MESS['MAIL_CONFIG_FORM_TIME_AGO_MINUTES_PLURAL_1'] = 'Последняя проверка #COUNT# минуты назад';
$MESS['MAIL_CONFIG_FORM_TIME_AGO_MINUTES_PLURAL_2'] = 'Последняя проверка #COUNT# минут назад';
$MESS['MAIL_CONFIG_FORM_TIME_AGO_HOURS_PLURAL_0'] = 'Последняя проверка #COUNT# час назад';
$MESS['MAIL_CONFIG_FORM_TIME_AGO_HOURS_PLURAL_1'] = 'Последняя проверка #COUNT# часа назад';
$MESS['MAIL_CONFIG_FORM_TIME_AGO_HOURS_PLURAL_2'] = 'Последняя проверка #COUNT# часов назад';
$MESS['MAIL_CONFIG_FORM_TIME_AGO_DAYS_PLURAL_0'] = 'Последняя проверка #COUNT# день назад';
$MESS['MAIL_CONFIG_FORM_TIME_AGO_DAYS_PLURAL_1'] = 'Последняя проверка #COUNT# дня назад';
$MESS['MAIL_CONFIG_FORM_TIME_AGO_DAYS_PLURAL_2'] = 'Последняя проверка #COUNT# дней назад';
$MESS['MAIL_CONFIG_FORM_PROVIDER_TITLE_IMAP'] = 'Корпоративная почта';
$MESS['MAIL_CONFIG_FORM_PROVIDER_TITLE_PREFIXED'] = 'Почтовый клиент #NAME#';
$MESS['MAIL_CONFIG_FORM_AVATAR_DELETE'] = 'Удалить изображение';
$MESS['MAIL_CONFIG_FORM_AVATAR_DELETE_PENDING'] = 'Изображение будет удалено после сохранения настроек';
$MESS['MAIL_CONFIG_FORM_AVATAR_EMPTY'] = 'Изображение не задано';
$MESS['MAIL_CONFIG_FORM_AVATAR_HINT'] = 'До 5 МБ, в формате JPEG или PNG, каждая сторона до 4096 пикселей, всего до 4 194 304 пикселей';
$MESS['MAIL_CONFIG_FORM_AVATAR_IMAGE_ERROR'] = 'Не удалось показать изображение';
$MESS['MAIL_CONFIG_FORM_AVATAR_LIMIT_ERROR'] = 'В изображении больше 4 194 304 пикселей, выберите меньшее';
$MESS['MAIL_CONFIG_FORM_AVATAR_LOADING'] = 'Сохранённое изображение загружается';
$MESS['MAIL_CONFIG_FORM_AVATAR_READ_ERROR'] = 'Не удалось загрузить сохранённое изображение';
$MESS['MAIL_CONFIG_FORM_AVATAR_REFRESH'] = 'Обновить изображение';
$MESS['MAIL_CONFIG_FORM_AVATAR_REFRESH_CONFLICT'] = 'Не удалось обновить изображение: оно уже изменилось, показано текущее';
$MESS['MAIL_CONFIG_FORM_AVATAR_REFRESH_HINT'] = 'Раз в неделю изображение обновляется, если фото в аккаунте изменилось';
$MESS['MAIL_CONFIG_FORM_AVATAR_REFRESH_PROGRESS'] = 'Фото аккаунта проверяется';
$MESS['MAIL_CONFIG_FORM_AVATAR_REFRESH_REMOVED'] = 'Изображение удалено: фото в аккаунте больше нет';
$MESS['MAIL_CONFIG_FORM_AVATAR_REFRESH_UNCHANGED'] = 'Фото аккаунта не изменилось';
$MESS['MAIL_CONFIG_FORM_AVATAR_REFRESH_UPDATED'] = 'Изображение заменено новым фото аккаунта';
$MESS['MAIL_CONFIG_FORM_AVATAR_RESET'] = 'Отменить изменение изображения';
$MESS['MAIL_CONFIG_FORM_AVATAR_RETRY'] = 'Попробовать ещё раз';
$MESS['MAIL_CONFIG_FORM_AVATAR_SAVED'] = 'Изображение сохранено';
$MESS['MAIL_CONFIG_FORM_AVATAR_SAVE_RESULT_UNKNOWN'] = 'Не удалось проверить, сохранились ли изменения. Проверьте изображение ящика, прежде чем менять его ещё раз';
$MESS['MAIL_CONFIG_FORM_AVATAR_SELECT'] = 'Выбрать файл';
$MESS['MAIL_CONFIG_FORM_AVATAR_SOURCE_DETACH_PENDING'] = 'После сохранения настроек изображение останется, но больше не будет связано с аккаунтом';
$MESS['MAIL_CONFIG_FORM_AVATAR_SOURCE_MANUAL'] = 'Своё изображение';
$MESS['MAIL_CONFIG_FORM_AVATAR_SOURCE_PROVIDER'] = 'Фото аккаунта #PROVIDER#';
$MESS['MAIL_CONFIG_FORM_AVATAR_SOURCE_PROVIDER_EMPTY'] = 'Фото аккаунта недоступно';
$MESS['MAIL_CONFIG_FORM_AVATAR_SOURCE_PROVIDER_HINT'] = 'Фото копируется из профиля аккаунта при сохранении настроек';
$MESS['MAIL_CONFIG_FORM_AVATAR_TITLE'] = 'Изображение ящика';
$MESS['MAIL_CONFIG_FORM_AVATAR_UNSAVED'] = 'Изображение не сохранено';
$MESS['MAIL_CONFIG_FORM_AVATAR_UPLOADING'] = 'Файл загружается';
$MESS['MAIL_CONFIG_FORM_AVATAR_UPLOAD_RETRY'] = 'Не удалось сохранить файл, выберите его ещё раз';
$MESS['MAIL_CONFIG_FORM_PROVIDER_TITLE_MAILHOST'] = 'Почта Битрикс24';
