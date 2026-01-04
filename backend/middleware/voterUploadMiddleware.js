/**
 * File Upload Middleware for Voter Face Images
 * Handles both file uploads and base64 image data for voter registration
 */

const multer = require('multer');
const sharp = require('sharp');
const path = require('path');
const fs = require('fs');

// Ensure uploads directory exists for voters
const uploadsDir = path.join(__dirname, '../uploads/voters');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Configure storage for voter face images
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `voter-face-${uniqueSuffix}${ext}`);
  }
});

// File filter for voter face images
const fileFilter = (req, file, cb) => {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only JPEG, PNG, and WebP images are allowed.'), false);
  }
};

// Configure multer for voter images
const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit
  }
});

// Image processing middleware for voter faces
const processVoterFace = async (req, res, next) => {
  if (!req.file) {
    return next();
  }

  try {
    const { filename } = req.file;
    const inputPath = path.join(uploadsDir, filename);
    const outputPath = path.join(uploadsDir, `processed-${filename}`);
    
    // Process image with Sharp - optimized for face recognition
    await sharp(inputPath)
      .resize(512, 512, {
        fit: 'cover',
        position: 'center'
      })
      .jpeg({ quality: 90 }) // Higher quality for biometric accuracy
      .toFile(outputPath);
    
    // Remove original file
    fs.unlinkSync(inputPath);
    
    // Update filename to processed version
    req.file.filename = `processed-${filename}`;
    req.file.path = outputPath;
    
    next();
  } catch (error) {
    console.error('Error processing voter face image:', error);
    next(error);
  }
};

// Helper function to save base64 image as file
const saveBase64Image = async (base64Data, voterId) => {
  try {
    // Remove data URL prefix if present
    const base64Image = base64Data.replace(/^data:image\/[a-z]+;base64,/, '');
    const imageBuffer = Buffer.from(base64Image, 'base64');
    
    // Generate unique filename
    const filename = `voter-face-${voterId}-${Date.now()}.jpg`;
    const filepath = path.join(uploadsDir, filename);
    
    // Process and save image
    await sharp(imageBuffer)
      .resize(512, 512, {
        fit: 'cover',
        position: 'center'
      })
      .jpeg({ quality: 90 })
      .toFile(filepath);
    
    return {
      filename: filename,
      path: filepath,
      url: `/uploads/voters/${filename}`
    };
  } catch (error) {
    console.error('Error saving base64 image:', error);
    throw error;
  }
};

// Error handling middleware for voter uploads
const handleVoterUploadError = (error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        message: 'Face image file too large. Maximum size is 5MB.'
      });
    }
    return res.status(400).json({
      success: false,
      message: error.message
    });
  } else if (error) {
    return res.status(400).json({
      success: false,
      message: error.message
    });
  }
  next();
};

module.exports = {
  upload,
  processVoterFace,
  handleVoterUploadError,
  saveBase64Image
};
