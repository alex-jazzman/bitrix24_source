;(function (window) {
	let oauthTrustedOrigins = null;

	function getOAuthMessage(code) {
		const messages = window.YANDEXTRAVEL_OAUTH_MESSAGES || {};

		return messages[code] || messages.failed || 'Authorization failed';
	}

	function getOAuthTrustedOrigins() {
		if (oauthTrustedOrigins === null) {
			oauthTrustedOrigins = new Set(window.YANDEXTRAVEL_OAUTH_TRUSTED_ORIGINS || []);
		}

		return oauthTrustedOrigins;
	}

	window.openYandextravelOAuthPopup = function(url) {
		const popup = BX.util.popup(url, 600, 700);

		if (popup) {
			let authSuccess = false;
			let messageReceived = false;
			let failureReason = '';

			const messageHandler = function(event) {
				if (!getOAuthTrustedOrigins().has(event.origin)) {
					console.warn('[Yandextravel OAuth] Blocked message from untrusted origin:', event.origin);

					return;
				}

				if (event.data && event.data.type === 'yandextravel_oauth_result') {
					messageReceived = true;
					authSuccess = event.data.success;
					failureReason = event.data.reason || '';

					if (!authSuccess) {
						console.warn('Yandextravel OAuth authorization failed or was cancelled');
					}
				}
			};

			window.addEventListener('message', messageHandler);

			const checkPopupClosed = setInterval(() => {
				if (popup.closed) {
					clearInterval(checkPopupClosed);
					window.removeEventListener('message', messageHandler);

					if (authSuccess) {
						// Finishing the connection changes the state of the line, so it is asked for by a
						// POST carrying the session id — a plain page open must not be able to do it. The
						// form also takes the page off the POST that opened it, so no browser asks about
						// resending form data.
						const finalizeForm = document.getElementById('yandextravel_finalize_form');

						if (finalizeForm) {
							finalizeForm.submit();
						} else {
							window.location.replace(window.location.href.split('#')[0]);
						}
					} else if (messageReceived && typeof BX !== 'undefined' && BX.UI && BX.UI.Notification) {
						BX.UI.Notification.Center.notify({
							content: getOAuthMessage(failureReason),
							position: 'top-right',
							autoHideDelay: 6000
						});
					}
				}
			}, 500);
		}

		return false;
	};
})(window);
