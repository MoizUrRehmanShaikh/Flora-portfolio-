/**
 * Firebase Authentication Module for Admin Dashboard
 * ---------------------------------------------------------------------------
 * Handles admin login, logout, auth state guards, and friendly error messages.
 * Admin accounts are created manually in Firebase Console -> Authentication.
 */

import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js';
import { auth, ADMIN_UIDS, isFirebaseConfigured } from './firebase-config.js';

/**
 * Resolves admin page URLs reliably relative to this module's path.
 * Works regardless of cleanUrls (/admin vs /admin/) or subpath deployments.
 * @param {string} filename
 * @returns {string}
 */
export function getAdminPageUrl(filename) {
  return new URL(`../../admin/${filename}`, import.meta.url).pathname;
}

/**
 * Maps Firebase Auth error codes to clear, user-friendly messages.
 * @param {string} code
 * @returns {string}
 */
export function getAuthErrorMessage(code) {
  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This admin account has been disabled.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Invalid email or password. Please verify your credentials.';
    case 'auth/too-many-requests':
      return 'Too many failed sign-in attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Check your internet connection and try again.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized in Firebase Authentication settings.';
    default:
      return 'Unable to sign in right now. Please check your Firebase configuration.';
  }
}

/**
 * Checks whether a user is allowed on the client if ADMIN_UIDS is populated.
 * Server-side enforcement always happens in firestore.rules.
 * @param {import('firebase/auth').User | null} user
 * @returns {boolean}
 */
export function isAuthorizedAdminUser(user) {
  if (!user) return false;
  if (Array.isArray(ADMIN_UIDS) && ADMIN_UIDS.length > 0) {
    return ADMIN_UIDS.includes(user.uid);
  }
  return true;
}

/**
 * Signs in the admin with email and password.
 * @param {string} email
 * @param {string} password
 * @returns {Promise<import('firebase/auth').User>}
 */
export async function loginAdmin(email, password) {
  if (!isFirebaseConfigured()) {
    throw new Error('Firebase is not configured yet. Update assets/js/firebase-config.js with your project credentials.');
  }

  await setPersistence(auth, browserLocalPersistence);
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);

  if (!isAuthorizedAdminUser(credential.user)) {
    await signOut(auth);
    throw new Error('Access denied: This account UID is not listed in ADMIN_UIDS.');
  }

  return credential.user;
}

/**
 * Signs out the current admin and redirects to the login page.
 */
export async function logoutAdmin() {
  try {
    await signOut(auth);
  } finally {
    window.location.replace(getAdminPageUrl('login.html'));
  }
}

/**
 * Protects private /admin/ pages. Redirects unauthenticated users to login.html.
 * @param {(user: import('firebase/auth').User) => void} onAuthenticated
 */
export function requireAdminAuth(onAuthenticated) {
  const loader = document.getElementById('authLoadingOverlay');

  if (!isFirebaseConfigured()) {
    if (loader) {
      loader.innerHTML = `
        <div class="text-center p-4" style="max-width: 480px;">
          <div class="text-warning mb-2"><i class="bi bi-gear-fill fs-1"></i></div>
          <h5 class="fw-bold">Firebase Setup Required</h5>
          <p class="text-muted small mb-3">
            Update <code>assets/js/firebase-config.js</code> with your Firebase Web App credentials
            and configure <code>firestore.rules</code> before using the Admin Dashboard.
          </p>
          <a href="${getAdminPageUrl('login.html')}" class="btn btn-primary btn-sm">Go to Login Page</a>
        </div>
      `;
    }
    return;
  }

  const unsubscribe = onAuthStateChanged(auth, async (user) => {
    unsubscribe();
    if (!user || !isAuthorizedAdminUser(user)) {
      if (user) {
        await signOut(auth).catch(() => {});
      }
      window.location.replace(getAdminPageUrl('login.html'));
      return;
    }

    if (loader) {
      loader.classList.add('d-none');
    }
    onAuthenticated(user);
  });
}

/**
 * Redirects already-authenticated admins away from login.html to the dashboard.
 */
export function redirectIfAuthenticated() {
  if (!isFirebaseConfigured()) return;

  const unsubscribe = onAuthStateChanged(auth, (user) => {
    unsubscribe();
    if (user && isAuthorizedAdminUser(user)) {
      window.location.replace(getAdminPageUrl('index.html'));
    }
  });
}

/**
 * Attaches login form handler when running on admin/login.html.
 */
function initLoginPage() {
  const loginForm = document.getElementById('adminLoginForm');
  if (!loginForm) return;

  redirectIfAuthenticated();

  const emailInput = document.getElementById('loginEmail');
  const passwordInput = document.getElementById('loginPassword');
  const submitBtn = document.getElementById('loginSubmitBtn');
  const spinner = document.getElementById('loginSpinner');
  const btnText = document.getElementById('loginBtnText');
  const errorBox = document.getElementById('loginErrorAlert');
  const togglePwdBtn = document.getElementById('togglePasswordBtn');
  const configWarning = document.getElementById('firebaseConfigWarning');

  if (configWarning && !isFirebaseConfigured()) {
    configWarning.classList.remove('d-none');
  }

  if (togglePwdBtn && passwordInput) {
    togglePwdBtn.addEventListener('click', () => {
      const isPassword = passwordInput.type === 'password';
      passwordInput.type = isPassword ? 'text' : 'password';
      togglePwdBtn.innerHTML = isPassword
        ? '<i class="bi bi-eye-slash"></i>'
        : '<i class="bi bi-eye"></i>';
    });
  }

  const showError = (msg) => {
    if (!errorBox) return;
    errorBox.textContent = msg;
    errorBox.classList.remove('d-none');
  };

  const setLoading = (loading) => {
    if (submitBtn) submitBtn.disabled = loading;
    if (spinner) spinner.classList.toggle('d-none', !loading);
    if (btnText) btnText.textContent = loading ? 'Signing in...' : 'Sign In to Dashboard';
  };

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (errorBox) errorBox.classList.add('d-none');

    const email = emailInput?.value.trim() || '';
    const password = passwordInput?.value || '';

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showError('Please enter a valid admin email address.');
      emailInput?.focus();
      return;
    }

    if (password.length < 6) {
      showError('Password must be at least 6 characters.');
      passwordInput?.focus();
      return;
    }

    setLoading(true);
    try {
      await loginAdmin(email, password);
      window.location.replace(getAdminPageUrl('index.html'));
    } catch (error) {
      const message = error.code ? getAuthErrorMessage(error.code) : error.message;
      showError(message);
      setLoading(false);
    }
  });
}

initLoginPage();
