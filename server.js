const express = require('express');
const multer = require('multer');
const path = require('path');
const url = require('url');
const { promisify } = require('util');
const fs = require('fs');
const convert = require('heic-convert');
const app = express();
const PORT = process.env.PORT || 3120;

const storage = multer.diskStorage({
	destination: (req, file, cb) => {
		cb(null, 'uploads/');
	},
	filename: (req, file, cb) => {
		cb(null, Date.now() + '-' + file.originalname);
	}
});
const upload = multer({ storage: storage });
const uploadMiddleware = upload.fields({ name: 'user-photos', maxCount: 10 });

// Content Security Policy - Allow API calls to same origin
app.use((req, res, next) => {
	res.setHeader(
		'Content-Security-Policy',
		"default-src 'self'; connect-src 'self'; frame-src https://www.youtube.com; worker-src blob: http://localhost:3120/*; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://unpkg.com; img-src 'self' data: https:; font-src 'self' data:"
	);
	next();
});

app.post('/photos/upload', upload.single('heic-photo'), function (req, res) {
	if (!req.file) {
		return res.status(400).send('No file uploaded');
	}
	(async () => {
		const inputBuffer = await promisify(fs.readFile)(req.file.path);
		const outputBuffer = await convert({
			buffer: inputBuffer,
			format: 'JPEG',
			quality: 1,
			name: 'temp-photo',
			// % Possibly add 'name' here?
		});

		await promisify(fs.writeFile)(`uploads/photo-${Date.now()}.jpg`, outputBuffer);

	})();
	fs.unlink(req.file.path, (err) => {
		if (err) {
			console.error('File cleanup failed:', err);
		} else {
			console.log('Uploaded file cleaned up successfully');
		}
	});
	res.redirect('/');
});

// API Routes
// const photosRoutes = require('./routes/photo');
// const profileRoutes = require('./routes/profile');
// const statsRoutes = require('./routes/stats');
// app.use('/api/photos', photosRoutes);
// app.use('/api/profile', profileRoutes);
// app.use('/api/stats', statsRoutes);

// 404 handler for API routes - return JSON instead of HTML
// app.use('/api/*', (req, res) => {
// 	res.status(404).json({ error: 'API endpoint not found' });
// });

// Serve static files from the root directory
app.use(express.static(path.join(__dirname)));

// Fallback to index.html for any unmatched routes (client-side routing support)
// app.get('*', (req, res) => {
// 	res.sendFile(path.join(__dirname, 'index.html'));
// });

// Start the server
app.listen(PORT, () => {
	console.log(`Server is running at http://localhost:${PORT}`);
});