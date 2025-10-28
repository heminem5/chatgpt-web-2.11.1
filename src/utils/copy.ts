export function copyToClip(text: string) {
	return new Promise((resolve, reject) => {
		try {
			navigator.clipboard.writeText(text);
			resolve(text);
		} catch (error) {
			reject(error);
		}
	});
}
