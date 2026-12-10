(() => {
	const require = (ext) => jn.require(ext);
	const { ComponentHelper } = require('helpers/component');
	const { isEntryPath } = require('note/kb/url-guard');

	// Full name of the shell, spelled the same here, in the declaration next to this file and in the
	// menu item built on the server.
	const SHELL_COMPONENT = 'note:note.kb';
	const OPEN_EVENT = 'note:kb:open';

	// Every opening of the shell from client code goes through this context: the version of the
	// component is taken from the list of components of the background one, and that list is the union
	// of what its extensions declare. A second opener by name would open the shell under '1.0' forever.
	class NoteKbBackground
	{
		constructor()
		{
			this.bindEvents();
		}

		bindEvents()
		{
			BX.addCustomEvent(OPEN_EVENT, (payload) => {
				const entryPath = typeof payload?.entryPath === 'string' ? payload.entryPath : '';

				// The openers hand over what stands after `/note` — `/document/5/`, `?from=chat`,
				// `#anchor` or nothing at all — so what is checked here is the form of a path. An
				// address of its own, leading anywhere, is not a page of the base.
				if (!isEntryPath(entryPath))
				{
					return;
				}

				// The background component has no widget of its own: without this flag the native
				// layer has no stack to put the shell into, and the opening is silently dropped.
				ComponentHelper.openLayout({
					name: SHELL_COMPONENT,
					canOpenInDefault: true,
					componentParams: { entryPath },
				});
			});
		}
	}

	this.NoteKbBackground = new NoteKbBackground();
})();
