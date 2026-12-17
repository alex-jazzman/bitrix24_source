(() => {
	const minFrameHeight = 500;

	const fitLessonFileFrames = () => {
		document.querySelectorAll('.learn-lesson-file-frame').forEach((frame) => {
			const frameTop = frame.getBoundingClientRect().top + window.scrollY;
			frame.style.height = `${Math.max(minFrameHeight, Math.floor(window.innerHeight - frameTop))}px`;
		});
	};

	if (document.readyState === 'loading')
	{
		document.addEventListener('DOMContentLoaded', fitLessonFileFrames);
	}
	else
	{
		fitLessonFileFrames();
	}

	window.addEventListener('load', fitLessonFileFrames);
	window.addEventListener('resize', fitLessonFileFrames);
})();
