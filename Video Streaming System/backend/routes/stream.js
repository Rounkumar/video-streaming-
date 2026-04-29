const express = require('express');
const router = express.Router();
const fs = require('fs-extra');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const multer = require('multer');

// Storage location for videos
const uploadDir = path.join(__dirname, '..', '..', 'recordings');
const hlsDir = path.join(__dirname, '..', '..', 'hls');

// Ensure directories exist
fs.ensureDirSync(uploadDir);
fs.ensureDirSync(hlsDir);

// In-memory storage for streams (production mein database use karna)
let streams = new Map();

// Configure multer for video upload
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        // Unique filename with timestamp
        const uniqueName = `${Date.now()}-${uuidv4()}-${file.originalname}`;
        cb(null, uniqueName);
    }
});

// File filter - sirf video files allow karna
const fileFilter = (req, file, cb) => {
    const allowedTypes = ['video/mp4', 'video/mpeg', 'video/quicktime', 'video/x-msvideo', 'video/webm'];
    if (allowedTypes.includes(file.mimetype)) {
        cb(null, true);
    } else {
        cb(new Error('Only video files are allowed!'), false);
    }
};

const upload = multer({ 
    storage: storage,
    fileFilter: fileFilter,
    limits: {
        fileSize: 1024 * 1024 * 500 // 500MB max file size
    }
});

// ==================== ROUTES ====================

/**
 * GET /api/streams
 * Get all active streams
 */
router.get('/streams', (req, res) => {
    try {
        const activeStreams = Array.from(streams.values());
        res.json(activeStreams);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch streams' });
    }
});

/**
 * POST /api/stream/create
 * Create a new stream
 * Body: { title: "Stream Title" }
 */
router.post('/stream/create', (req, res) => {
    try {
        const { title } = req.body;
        const streamKey = uuidv4();
        const streamUrl = `rtmp://localhost/live/${streamKey}`;
        const hlsUrl = `http://localhost:8080/hls/${streamKey}.m3u8`;
        
        const newStream = {
            streamKey: streamKey,
            title: title || 'Untitled Stream',
            streamUrl: streamUrl,
            hlsUrl: hlsUrl,
            status: 'inactive',
            createdAt: new Date().toISOString(),
            viewerCount: 0
        };
        
        streams.set(streamKey, newStream);
        
        res.status(201).json({
            success: true,
            ...newStream
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to create stream' });
    }
});

/**
 * POST /api/upload
 * Upload video file
 */
router.post('/upload', upload.single('video'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No video file uploaded' });
        }
        
        const { title } = req.body;
        const videoId = uuidv4();
        
        // Store video info (in production, save to database)
        const videoInfo = {
            id: videoId,
            title: title || 'Untitled Video',
            filename: req.file.filename,
            path: `/recordings/${req.file.filename}`,
            size: req.file.size,
            mimetype: req.file.mimetype,
            uploadedAt: new Date().toISOString()
        };
        
        // For now, we'll just return success
        // In production, save videoInfo to database
        
        res.json({
            success: true,
            video: videoInfo,
            message: 'Video uploaded successfully'
        });
        
    } catch (error) {
        console.error('Upload error:', error);
        res.status(500).json({ error: 'Failed to upload video' });
    }
});

/**
 * GET /api/stream/status/:streamKey
 * Get status of a specific stream
 */
router.get('/stream/status/:streamKey', (req, res) => {
    try {
        const { streamKey } = req.params;
        const stream = streams.get(streamKey);
        
        if (!stream) {
            return res.status(404).json({ error: 'Stream not found' });
        }
        
        res.json(stream);
    } catch (error) {
        res.status(500).json({ error: 'Failed to get stream status' });
    }
});

/**
 * PUT /api/stream/update/:streamKey
 * Update stream status (active/inactive)
 */
router.put('/stream/update/:streamKey', (req, res) => {
    try {
        const { streamKey } = req.params;
        const { status, viewerCount } = req.body;
        
        const stream = streams.get(streamKey);
        if (!stream) {
            return res.status(404).json({ error: 'Stream not found' });
        }
        
        if (status) stream.status = status;
        if (viewerCount !== undefined) stream.viewerCount = viewerCount;
        
        streams.set(streamKey, stream);
        
        res.json({
            success: true,
            stream: stream
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to update stream' });
    }
});

/**
 * DELETE /api/stream/delete/:streamKey
 * Delete a stream
 */
router.delete('/stream/delete/:streamKey', (req, res) => {
    try {
        const { streamKey } = req.params;
        
        if (!streams.has(streamKey)) {
            return res.status(404).json({ error: 'Stream not found' });
        }
        
        streams.delete(streamKey);
        
        res.json({
            success: true,
            message: 'Stream deleted successfully'
        });
    } catch (error) {
        res.status(500).json({ error: 'Failed to delete stream' });
    }
});

/**
 * GET /api/videos
 * Get list of uploaded videos
 */
router.get('/videos', async (req, res) => {
    try {
        const files = await fs.readdir(uploadDir);
        const videos = files.filter(file => {
            const ext = path.extname(file).toLowerCase();
            return ['.mp4', '.webm', '.mov', '.avi'].includes(ext);
        }).map(file => {
            return {
                filename: file,
                path: `/recordings/${file}`,
                uploadedAt: fs.statSync(path.join(uploadDir, file)).mtime
            };
        });
        
        res.json(videos);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch videos' });
    }
});

/**
 * GET /api/health
 * Health check endpoint
 */
router.get('/health', (req, res) => {
    res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        streamsCount: streams.size
    });
});

module.exports = router;