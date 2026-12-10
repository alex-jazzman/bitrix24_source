(() => {
	const require = (ext) => jn.require(ext);

	// showComponent before the native view is ready leaves the screen on its own placeholder forever:
	// the call neither throws nor completes, so onViewLoaded is the only safe place for it.
	BX.onViewLoaded(() => {
		try
		{
			// Requiring inside the guard on purpose: an extension the server cannot build throws here,
			// and an exception let out of this script leaves the reader on the placeholder for good.
			const { NoteKbOpener } = require('note/kb');

			NoteKbOpener.open({
				layout,
				entryPath: BX.componentParameters.get('entryPath', ''),
			});
		}
		catch (error)
		{
			// The reader is shown no text of an exception: a shell that cannot be built is a screen with
			// nothing in it, so it goes away and the failure stays in the console.
			console.error(error);
			layout.close();
		}
	});
})();
