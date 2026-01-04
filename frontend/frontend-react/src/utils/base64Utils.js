/**
 * Utility functions for base64 encoding/decoding that are CSP-compliant
 * (avoiding the use of atob() which is blocked by Content Security Policy)
 */

/**
 * Decodes a base64 string to a binary string without using atob()
 * @param {string} base64 - The base64 string to decode
 * @returns {string} - The decoded binary string
 */
export const base64ToBinary = (base64) => {
  // Add padding if needed
  const padding = '='.repeat((4 - base64.length % 4) % 4);
  const base64WithPadding = base64 + padding;
  
  const lookup = {
    '/': 63, '+': 62,
    '0': 52, '1': 53, '2': 54, '3': 55, '4': 56, '5': 57, '6': 58, '7': 59, '8': 60, '9': 61,
    'A': 0, 'B': 1, 'C': 2, 'D': 3, 'E': 4, 'F': 5, 'G': 6, 'H': 7, 'I': 8, 'J': 9, 'K': 10, 'L': 11, 'M': 12,
    'N': 13, 'O': 14, 'P': 15, 'Q': 16, 'R': 17, 'S': 18, 'T': 19, 'U': 20, 'V': 21, 'W': 22, 'X': 23, 'Y': 24, 'Z': 25,
    'a': 26, 'b': 27, 'c': 28, 'd': 29, 'e': 30, 'f': 31, 'g': 32, 'h': 33, 'i': 34, 'j': 35, 'k': 36, 'l': 37, 'm': 38,
    'n': 39, 'o': 40, 'p': 41, 'q': 42, 'r': 43, 's': 44, 't': 45, 'u': 46, 'v': 47, 'w': 48, 'x': 49, 'y': 50, 'z': 51
  };
  
  let result = '';
  let bits = 0;
  let bitsLength = 0;
  
  for (let i = 0; i < base64WithPadding.length; i++) {
    if (base64WithPadding[i] === '=') continue;
    bits = (bits << 6) | lookup[base64WithPadding[i]];
    bitsLength += 6;
    if (bitsLength >= 8) {
      bitsLength -= 8;
      result += String.fromCharCode((bits >> bitsLength) & 0xff);
    }
  }
  
  return result;
};

/**
 * Converts a base64 data URL to a Blob object
 * @param {string} dataUrl - The data URL (e.g., from canvas.toDataURL())
 * @returns {Blob} - The converted Blob
 */
export const dataURLtoBlob = (dataUrl) => {
  const arr = dataUrl.split(',');
  const mime = arr[0].match(/:(.*?);/)[1];
  const bstr = base64ToBinary(arr[1]);
  
  const ab = new ArrayBuffer(bstr.length);
  const ia = new Uint8Array(ab);
  
  for (let i = 0; i < bstr.length; i++) {
    ia[i] = bstr.charCodeAt(i);
  }
  
  return new Blob([ab], { type: mime });
};

/**
 * Converts a base64 data URL to a File object
 * @param {string} dataUrl - The data URL
 * @param {string} filename - The filename to use
 * @returns {File} - The converted File
 */
export const dataURLtoFile = (dataUrl, filename) => {
  const blob = dataURLtoBlob(dataUrl);
  return new File([blob], filename, { type: blob.type });
};