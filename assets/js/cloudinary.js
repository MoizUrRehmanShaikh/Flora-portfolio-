/**
 * Cloudinary Image Upload Module (Unsigned Upload Preset Only)
 * ---------------------------------------------------------------------------
 * SECURITY NOTE:
 * Never place Cloudinary API Secrets or signed upload credentials in frontend JS.
 * Configure a restricted UNSIGNED upload preset in your Cloudinary Dashboard:
 *   Settings -> Upload -> Upload Presets -> Add upload preset -> Signing Mode: Unsigned
 * Restrict allowed formats (jpg, png, webp, gif, ico) and max file size in the preset.
 */

export const cloudinaryConfig = {
  cloudName: 'YOUR_CLOUDINARY_CLOUD_NAME',
  uploadPreset: 'YOUR_UNSIGNED_UPLOAD_PRESET',
  folder: 'portfolio'
};

export const IMAGE_VALIDATION_DEFAULTS = {
  maxSizeBytes: 5 * 1024 * 1024, // 5 MB
  allowedMimeTypes: [
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/x-icon',
    'image/vnd.microsoft.icon'
  ]
};

/**
 * Checks whether Cloudinary placeholders have been configured.
 * @returns {boolean}
 */
export function isCloudinaryConfigured() {
  return Boolean(
    cloudinaryConfig.cloudName &&
    !cloudinaryConfig.cloudName.startsWith('YOUR_') &&
    cloudinaryConfig.uploadPreset &&
    !cloudinaryConfig.uploadPreset.startsWith('YOUR_')
  );
}

/**
 * Validates file type and file size prior to uploading.
 * @param {File} file
 * @param {{ maxSizeBytes?: number, allowedMimeTypes?: string[] }} [options]
 * @returns {{ valid: boolean, error?: string }}
 */
export function validateImageFile(file, options = {}) {
  if (!file) {
    return { valid: false, error: 'Please select an image file.' };
  }

  const allowedTypes = options.allowedMimeTypes || IMAGE_VALIDATION_DEFAULTS.allowedMimeTypes;
  const maxSize = options.maxSizeBytes || IMAGE_VALIDATION_DEFAULTS.maxSizeBytes;

  if (!allowedTypes.includes(file.type)) {
    return {
      valid: false,
      error: 'Invalid file type. Allowed formats: JPG, PNG, WebP, GIF, or ICO.'
    };
  }

  if (file.size > maxSize) {
    const maxMb = (maxSize / (1024 * 1024)).toFixed(1);
    return {
      valid: false,
      error: `File size exceeds the ${maxMb} MB limit.`
    };
  }

  return { valid: true };
}

/**
 * Generates a temporary Data URL for immediate local preview.
 * @param {File} file
 * @returns {Promise<string>}
 */
export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image preview.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Uploads a validated image directly to Cloudinary with live progress updates.
 * @param {File} file
 * @param {{
 *   folder?: string,
 *   onProgress?: (percent: number) => void,
 *   maxSizeBytes?: number,
 *   allowedMimeTypes?: string[]
 * }} [options]
 * @returns {Promise<{ secureUrl: string, publicId: string, width: number, height: number }>}
 */
export function uploadImageToCloudinary(file, options = {}) {
  return new Promise((resolve, reject) => {
    if (!isCloudinaryConfigured()) {
      reject(new Error('Cloudinary is not configured. Update assets/js/cloudinary.js with your cloudName and unsigned uploadPreset.'));
      return;
    }

    const validation = validateImageFile(file, options);
    if (!validation.valid) {
      reject(new Error(validation.error));
      return;
    }

    const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudinaryConfig.cloudName)}/image/upload`;
    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', cloudinaryConfig.uploadPreset);
    formData.append('folder', options.folder || cloudinaryConfig.folder);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint);

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable && typeof options.onProgress === 'function') {
        const percent = Math.round((event.loaded / event.total) * 100);
        options.onProgress(percent);
      }
    });

    xhr.addEventListener('load', () => {
      try {
        const response = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300 && response.secure_url) {
          resolve({
            secureUrl: response.secure_url,
            publicId: response.public_id || '',
            width: response.width || 0,
            height: response.height || 0
          });
        } else {
          const message = response.error?.message || `Cloudinary upload failed (HTTP ${xhr.status}).`;
          reject(new Error(message));
        }
      } catch {
        reject(new Error('Unexpected response from Cloudinary upload endpoint.'));
      }
    });

    xhr.addEventListener('error', () => {
      reject(new Error('Network error while uploading image to Cloudinary.'));
    });

    xhr.send(formData);
  });
}

/**
 * Binds a complete image upload widget (file input + dropzone + preview + progress bar + URL input).
 * @param {{
 *   fileInputId: string,
 *   dropzoneId: string,
 *   previewImgId: string,
 *   urlInputId: string,
 *   progressWrapId: string,
 *   progressBarId: string,
 *   statusId: string,
 *   folder?: string
 * }} ids
 */
export function bindCloudinaryUploader(ids) {
  const fileInput = document.getElementById(ids.fileInputId);
  const dropzone = document.getElementById(ids.dropzoneId);
  const previewImg = document.getElementById(ids.previewImgId);
  const urlInput = document.getElementById(ids.urlInputId);
  const progressWrap = document.getElementById(ids.progressWrapId);
  const progressBar = document.getElementById(ids.progressBarId);
  const statusEl = document.getElementById(ids.statusId);

  if (!fileInput || !dropzone || !urlInput) return;

  const updatePreview = (src) => {
    if (!previewImg) return;
    if (src) {
      previewImg.src = src;
      previewImg.classList.remove('d-none');
    } else {
      previewImg.removeAttribute('src');
      previewImg.classList.add('d-none');
    }
  };

  const setStatus = (msg, isError = false) => {
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.className = `small mt-2 ${isError ? 'text-danger' : 'text-muted'}`;
  };

  urlInput.addEventListener('input', () => {
    updatePreview(urlInput.value.trim());
  });

  const handleFile = async (file) => {
    const check = validateImageFile(file);
    if (!check.valid) {
      setStatus(check.error, true);
      fileInput.value = '';
      return;
    }

    try {
      const localPreview = await readFileAsDataUrl(file);
      updatePreview(localPreview);
    } catch {
      // Non-fatal preview error
    }

    if (progressWrap && progressBar) {
      progressWrap.classList.remove('d-none');
      progressBar.style.width = '0%';
      progressBar.textContent = '0%';
    }
    setStatus('Uploading image to Cloudinary...');

    try {
      const result = await uploadImageToCloudinary(file, {
        folder: ids.folder || cloudinaryConfig.folder,
        onProgress: (percent) => {
          if (progressBar) {
            progressBar.style.width = `${percent}%`;
            progressBar.textContent = `${percent}%`;
          }
        }
      });

      urlInput.value = result.secureUrl;
      updatePreview(result.secureUrl);
      setStatus('Upload complete. Save changes to update Firestore.');
    } catch (error) {
      setStatus(error.message, true);
    } finally {
      fileInput.value = '';
      setTimeout(() => {
        if (progressWrap) progressWrap.classList.add('d-none');
      }, 1500);
    }
  };

  dropzone.addEventListener('click', () => fileInput.click());

  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });

  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('dragover');
  });

  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFile(file);
  });

  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (file) handleFile(file);
  });

  return {
    setPreview: updatePreview,
    resetStatus: () => setStatus('')
  };
}
