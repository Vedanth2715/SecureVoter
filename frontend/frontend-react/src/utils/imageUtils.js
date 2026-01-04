/**
 * Image Utilities for SecureVoter
 * Provides consistent base64 encoding/decoding and image processing
 */

/**
 * Fix base64 padding issues
 * @param {string} base64String - Base64 encoded string
 * @returns {string} - Fixed base64 string with proper padding
 */
export const fixBase64Padding = (base64String) => {
  if (!base64String) return '';
  
  // Remove data URL prefix if present
  let cleaned = base64String.replace(/^data:image\/[^;]+;base64,/, '');
  
  // Add padding if needed
  const missing = cleaned.length % 4;
  if (missing) {
    cleaned += '='.repeat(4 - missing);
  }
  
  return cleaned;
};

/**
 * Convert data URL to blob with proper error handling
 * @param {string} dataURL - Data URL string
 * @returns {Blob} - Blob object
 */
export const dataURLtoBlob = (dataURL) => {
  try {
    if (!dataURL || !dataURL.includes(',')) {
      throw new Error('Invalid data URL format');
    }

    const arr = dataURL.split(',');
    const mime = arr[0].match(/:(.*?);/)[1];
    const bstr = atob(fixBase64Padding(arr[1]));
    let n = bstr.length;
    const u8arr = new Uint8Array(n);

    while (n--) {
      u8arr[n] = bstr.charCodeAt(n);
    }

    return new Blob([u8arr], { type: mime });
  } catch (error) {
    console.error('Error converting data URL to blob:', error);
    throw new Error('Failed to convert image data. Please try again.');
  }
};

/**
 * Validate image file before processing
 * @param {File} file - Image file
 * @returns {Object} - Validation result
 */
export const validateImageFile = (file) => {
  const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  const maxSize = 10 * 1024 * 1024; // 10MB
  const minSize = 1024; // 1KB

  if (!file) {
    return { valid: false, error: 'No file provided' };
  }

  if (!validTypes.includes(file.type)) {
    return { valid: false, error: 'Invalid file type. Please use JPEG, PNG, or WebP.' };
  }

  if (file.size > maxSize) {
    return { valid: false, error: 'File too large. Maximum size is 10MB.' };
  }

  if (file.size < minSize) {
    return { valid: false, error: 'File too small. Minimum size is 1KB.' };
  }

  return { valid: true };
};

/**
 * Convert webcam screenshot to standardized format
 * @param {string} screenshot - Webcam screenshot data URL
 * @returns {Object} - Processing result with file and metadata
 */
export const processWebcamScreenshot = (screenshot) => {
  try {
    if (!screenshot) {
      throw new Error('No screenshot provided');
    }

    // Ensure proper data URL format
    if (!screenshot.startsWith('data:image/')) {
      throw new Error('Invalid screenshot format');
    }

    const blob = dataURLtoBlob(screenshot);
    const file = new File([blob], `capture-${Date.now()}.jpg`, { 
      type: 'image/jpeg',
      lastModified: Date.now()
    });

    const validation = validateImageFile(file);
    if (!validation.valid) {
      throw new Error(validation.error);
    }

    return {
      success: true,
      file: file,
      size: file.size,
      type: file.type,
      timestamp: Date.now()
    };
  } catch (error) {
    console.error('Error processing webcam screenshot:', error);
    return {
      success: false,
      error: error.message || 'Failed to process screenshot'
    };
  }
};

/**
 * Create standardized base64 data URL
 * @param {string} base64Data - Base64 encoded image data
 * @param {string} mimeType - MIME type (default: image/jpeg)
 * @returns {string} - Standardized data URL
 */
export const createDataURL = (base64Data, mimeType = 'image/jpeg') => {
  const cleaned = fixBase64Padding(base64Data);
  return `data:${mimeType};base64,${cleaned}`;
};

/**
 * Extract clean base64 from data URL
 * @param {string} dataURL - Data URL or base64 string
 * @returns {string} - Clean base64 string
 */
export const extractBase64 = (dataURL) => {
  if (!dataURL) return '';
  
  if (dataURL.startsWith('data:')) {
    return fixBase64Padding(dataURL.split(',')[1] || '');
  }
  
  return fixBase64Padding(dataURL);
};
