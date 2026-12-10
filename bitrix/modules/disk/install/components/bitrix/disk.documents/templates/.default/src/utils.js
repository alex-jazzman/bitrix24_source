import 'main.polyfill.intersectionobserver';

let intersectionObserver;
function observeIntersection(entity, callback)
{
	if (!intersectionObserver)
	{
		intersectionObserver = new IntersectionObserver(function(entries) {
			entries.forEach((entry) => {
				if (entry.isIntersecting)
				{
					intersectionObserver.unobserve(entry.target);
					const observedCallback = entry.target.observedCallback;
					delete entry.target.observedCallback;
					setTimeout(observedCallback);
				}
			});
		}, {
			threshold: 0
		});
	}
	entity.observedCallback = callback;

	intersectionObserver.observe(entity);
}

function keepFocusThroughMenuClose(focusFn)
{
	const onRestore = (event) => {
		event.preventDefault();
		document.removeEventListener('a11y:restore-focus', onRestore, true);
	};

	document.addEventListener('a11y:restore-focus', onRestore, true);

	setTimeout(() => {
		document.removeEventListener('a11y:restore-focus', onRestore, true);
	}, 2000);

	setTimeout(focusFn, 0);
}

// every failed cell asks for the same text, and an assertive announcement breaks the current one
let lastAnnouncement = null;

// ui.a11y is reached through its namespace: a static import would bind an extension the cells of
// this bundle have to stay loadable without
function announceAssertively(message)
{
	if (message === lastAnnouncement)
	{
		return;
	}

	lastAnnouncement = message;
	BX.UI?.Accessibility?.LiveAnnouncer?.announce(message, 'assertive');
}

function forgetAnnouncement()
{
	lastAnnouncement = null;
}

export {
	observeIntersection,
	keepFocusThroughMenuClose,
	announceAssertively,
	forgetAnnouncement,
}
