async function loadDocument() {
	const viewer = new DjVu.Viewer();
	viewer.render(document.getElementById('for_viewer'));
	await viewer.loadDocumentByUrl('uploads/outset.djvu');

	viewer.configure({ // you also can pass the same object as a second parameter to .loadDocumentByUrl()
		pageNumber: 1,
		name: "cmbr.djvu",
		// viewMode: 'continuous',
		pageNumber: 1,
		pageRotation: 0,
		pageScale: 0.1,
		language: 'en',
		theme: 'dark',
		djvuOptions: {
			baseUrl: "/uploads/"
		},
		uiOptions: {
			hideFullPageSwitch: false,
			changePageOnScroll: false,
			showContentsAutomatically: false,
			onSaveNotification: {
				text: "Here is your notification/agreement for the user",
				yesButton: "Text on the yes button",
				// optional
				noButton: "Text on the no button",
				// optional
			},
			hideOpenAndCloseButtons: false,
			hidePrintButton: true,
			hideSaveButton: false,
		},
	});

	viewer.on(Djvu.Viewer.Events.PAGE_NUMBER_CHANGED, () => { // no args are passed here
		console.log('Page number changed to', viewer.getPageNumber());
	});

}

window.onload = function () {
	// save as a global value
	// window.ViewerInstance = new DjVu.Viewer();
	// render into the element
	// window.ViewerInstance.render(
	// document.querySelector("#for_viewer")
	// );
	loadDocument();
};
