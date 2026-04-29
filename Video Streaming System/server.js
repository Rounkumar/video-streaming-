const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const cors = require('cors');

const app = express();
const PORT = 5556;

app.use(cors());
app.use(express.json());
app.use(express.static('frontend'));
app.use('/uploads', express.static('uploads'));

if (!fs.existsSync('uploads')) fs.mkdirSync('uploads');

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, 'uploads/'),
    filename: (req, file, cb) => {
        cb(null, Date.now() + path.extname(file.originalname));
    }
});

const upload = multer({ storage: storage, limits: { fileSize: 500 * 1024 * 1024 } });

app.post('/api/upload', upload.single('video'), (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    res.json({ success: true, message: 'Video uploaded!', filename: req.file.filename });
});

app.get('/api/videos', (req, res) => {
    fs.readdir('uploads/', (err, files) => {
        if (err) return res.json([]);
        const videos = files.filter(f => f.match(/\.(mp4|mov|avi|mkv|webm)$/i));
        res.json(videos.map((f, i) => ({ 
            id: i, 
            title: f.replace(/\.[^/.]+$/, ''), 
            filename: f, 
            filepath: `/uploads/${f}` 
        })));
    });
});

app.get('/api/stream/:filename', (req, res) => {
    const videoPath = path.join(__dirname, 'uploads', req.params.filename);
    if (!fs.existsSync(videoPath)) return res.status(404).send('Video not found');
    
    const stat = fs.statSync(videoPath);
    const fileSize = stat.size;
    const range = req.headers.range;
    
    if (range) {
        const parts = range.replace(/bytes=/, "").split("-");
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
        const chunksize = (end - start) + 1;
        const stream = fs.createReadStream(videoPath, { start, end });
        
        res.writeHead(206, {
            'Content-Range': `bytes ${start}-${end}/${fileSize}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': chunksize,
            'Content-Type': 'video/mp4'
        });
        stream.pipe(res);
    } else {
        res.writeHead(200, {
            'Content-Length': fileSize,
            'Content-Type': 'video/mp4'
        });
        fs.createReadStream(videoPath).pipe(res);
    }
});

app.listen(PORT, () => {
    console.log(`🚀 Server running at http://localhost:${PORT}`);
    console.log(`📤 Upload: http://localhost:${PORT}/api/upload`);
    console.log(`📋 Videos: http://localhost:${PORT}/api/videos`);
});
