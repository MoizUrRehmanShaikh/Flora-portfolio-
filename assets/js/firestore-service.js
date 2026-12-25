/**
 * Reusable Firestore CRUD, Real-time Subscription, and UI Utilities
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  orderBy,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';
import { db } from './firebase-config.js';

export {
  collection,
  doc,
  query,
  where,
  orderBy,
  serverTimestamp
};

/**
 * Escapes HTML special characters to prevent XSS when rendering dynamic content.
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Validates and returns a safe http(s) or relative URL, or empty string if unsafe.
 * Prevents javascript: or data: URL injection from untrusted inputs.
 * @param {string} url
 * @returns {string}
 */
export function sanitizeUrl(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') || trimmed.startsWith('./') || trimmed.startsWith('../') || trimmed.startsWith('#')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
  } catch {
    return '';
  }
  return '';
}

/**
 * Generates a meaningful, URL-safe, collision-resistant Firestore document ID.
 * Example: generateDocumentId('E-Commerce App') -> 'e-commerce-app-k9x2m4'
 * @param {string} label
 * @param {string} fallbackPrefix
 * @returns {string}
 */
export function generateDocumentId(label, fallbackPrefix = 'item') {
  const slug = String(label || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${slug || fallbackPrefix}-${suffix}`;
}

/**
 * Formats a Firestore Timestamp, Date, or ISO string into a readable date string.
 * @param {any} ts
 * @param {boolean} includeTime
 * @returns {string}
 */
export function formatTimestamp(ts, includeTime = false) {
  if (!ts) return '—';
  let date;
  if (typeof ts.toDate === 'function') {
    date = ts.toDate();
  } else if (ts instanceof Date) {
    date = ts;
  } else if (typeof ts.seconds === 'number') {
    date = new Date(ts.seconds * 1000);
  } else {
    date = new Date(ts);
  }
  if (Number.isNaN(date.getTime())) return '—';

  const options = includeTime
    ? { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { year: 'numeric', month: 'short', day: 'numeric' };
  return date.toLocaleDateString('en-US', options);
}

/**
 * Fetches a single document by collection and ID.
 * @param {string} collectionName
 * @param {string} docId
 * @returns {Promise<{id: string, [key: string]: any} | null>}
 */
export async function getDocument(collectionName, docId) {
  const snap = await getDoc(doc(db, collectionName, docId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

/**
 * Fetches all documents in a collection (optionally with constraints).
 * @param {string} collectionName
 * @param {Array} constraints
 * @returns {Promise<Array>}
 */
export async function getCollection(collectionName, constraints = []) {
  const q = constraints.length
    ? query(collection(db, collectionName), ...constraints)
    : collection(db, collectionName);
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/**
 * Creates or updates a document with a specific ID, attaching timestamps.
 * @param {string} collectionName
 * @param {string} docId
 * @param {object} data
 * @param {boolean} isNew
 * @returns {Promise<string>}
 */
export async function saveDocument(collectionName, docId, data, isNew = false) {
  const ref = doc(db, collectionName, docId);
  if (isNew) {
    await setDoc(ref, {
      ...data,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  } else {
    await updateDoc(ref, {
      ...data,
      updatedAt: serverTimestamp()
    });
  }
  return docId;
}

/**
 * Upserts a settings document (settings/profile, settings/hero, etc.) while
 * preserving createdAt if the document already exists.
 * @param {string} settingId
 * @param {object} data
 * @returns {Promise<void>}
 */
export async function saveSettingsDocument(settingId, data) {
  const ref = doc(db, 'settings', settingId);
  const existing = await getDoc(ref);
  const payload = {
    ...data,
    createdAt: existing.exists() && existing.data().createdAt
      ? existing.data().createdAt
      : serverTimestamp(),
    updatedAt: serverTimestamp()
  };
  await setDoc(ref, payload);
}

/**
 * Creates a document in a collection using a meaningful generated ID.
 * @param {string} collectionName
 * @param {string} labelForId
 * @param {object} data
 * @returns {Promise<string>}
 */
export async function createNamedDocument(collectionName, labelForId, data) {
  const docId = generateDocumentId(labelForId, collectionName.slice(0, 4));
  await saveDocument(collectionName, docId, data, true);
  return docId;
}

/**
 * Updates specific fields of a document.
 * @param {string} collectionName
 * @param {string} docId
 * @param {object} data
 * @returns {Promise<void>}
 */
export async function patchDocument(collectionName, docId, data) {
  await updateDoc(doc(db, collectionName, docId), {
    ...data,
    updatedAt: serverTimestamp()
  });
}

/**
 * Deletes a document by collection and ID.
 * @param {string} collectionName
 * @param {string} docId
 * @returns {Promise<void>}
 */
export async function removeDocument(collectionName, docId) {
  await deleteDoc(doc(db, collectionName, docId));
}

/**
 * Subscribes to a single document in real time with onSnapshot.
 * @param {string} collectionName
 * @param {string} docId
 * @param {(data: object | null) => void} onData
 * @param {(err: Error) => void} [onError]
 * @returns {() => void} unsubscribe function
 */
export function subscribeDocument(collectionName, docId, onData, onError) {
  return onSnapshot(
    doc(db, collectionName, docId),
    (snap) => {
      onData(snap.exists() ? { id: snap.id, ...snap.data() } : null);
    },
    (error) => {
      console.error(`Firestore error (${collectionName}/${docId}):`, error);
      if (onError) onError(error);
    }
  );
}

/**
 * Subscribes to a Firestore collection or query in real time with onSnapshot.
 * @param {string} collectionName
 * @param {Array} constraints
 * @param {(items: Array) => void} onData
 * @param {(err: Error) => void} [onError]
 * @returns {() => void} unsubscribe function
 */
export function subscribeCollection(collectionName, constraints, onData, onError) {
  const q = constraints && constraints.length
    ? query(collection(db, collectionName), ...constraints)
    : collection(db, collectionName);

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      onData(items);
    },
    (error) => {
      console.error(`Firestore collection error (${collectionName}):`, error);
      if (onError) onError(error);
    }
  );
}

/**
 * Sorts items client-side by displayOrder (ascending), then createdAt (descending).
 * Avoids requiring Firestore composite indexes for simple ordering.
 * @param {Array} items
 * @returns {Array}
 */
export function sortByOrderAndDate(items) {
  return [...items].sort((a, b) => {
    const orderA = Number.isFinite(Number(a.displayOrder)) ? Number(a.displayOrder) : 9999;
    const orderB = Number.isFinite(Number(b.displayOrder)) ? Number(b.displayOrder) : 9999;
    if (orderA !== orderB) return orderA - orderB;

    const timeA = a.createdAt?.seconds || 0;
    const timeB = b.createdAt?.seconds || 0;
    return timeB - timeA;
  });
}

/**
 * Displays a Bootstrap 5 toast notification in the admin/public UI.
 * @param {string} message
 * @param {'success' | 'danger' | 'warning' | 'info'} type
 */
export function showToast(message, type = 'success') {
  let container = document.getElementById('appToastContainer');
  if (!container) {
    container = document.createElement('div');
    container.id = 'appToastContainer';
    container.className = 'toast-container position-fixed bottom-0 end-0 p-3';
    container.style.zIndex = '1090';
    document.body.appendChild(container);
  }

  const iconMap = {
    success: 'bi-check-circle-fill text-success',
    danger: 'bi-exclamation-triangle-fill text-danger',
    warning: 'bi-exclamation-circle-fill text-warning',
    info: 'bi-info-circle-fill text-primary'
  };

  const toastEl = document.createElement('div');
  toastEl.className = 'toast align-items-center bg-white border shadow-sm';
  toastEl.setAttribute('role', 'alert');
  toastEl.setAttribute('aria-live', 'assertive');
  toastEl.setAttribute('aria-atomic', 'true');
  toastEl.innerHTML = `
    <div class="d-flex align-items-center px-3 py-2">
      <i class="bi ${iconMap[type] || iconMap.info} me-2 fs-5"></i>
      <div class="toast-body p-0 flex-grow-1 small fw-medium text-dark">${escapeHtml(message)}</div>
      <button type="button" class="btn-close ms-2" data-bs-dismiss="toast" aria-label="Close"></button>
    </div>
  `;

  container.appendChild(toastEl);
  if (window.bootstrap?.Toast) {
    const toast = new window.bootstrap.Toast(toastEl, { delay: 3800 });
    toastEl.addEventListener('hidden.bs.toast', () => toastEl.remove());
    toast.show();
  } else {
    setTimeout(() => toastEl.remove(), 4000);
  }
}
