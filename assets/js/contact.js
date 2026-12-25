/**
 * Public Contact Form & Contact Info Module
 * ---------------------------------------------------------------------------
 * Loads dynamic contact metadata from Firestore settings/profile and stores
 * validated visitor inquiries in the Cloud Firestore `messages` collection.
 */

import { doc, setDoc } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';
import { db, isFirebaseConfigured } from './firebase-config.js';
import {
  subscribeDocument,
  generateDocumentId,
  serverTimestamp
} from './firestore-service.js';

function validateContactForm({ name, email, subject, message }) {
  if (name.length < 2 || name.length > 100) {
    return 'Full name must be between 2 and 100 characters.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 150) {
    return 'Please enter a valid email address.';
  }
  if (subject.length < 2 || subject.length > 200) {
    return 'Subject must be between 2 and 200 characters.';
  }
  if (message.length < 10 || message.length > 5000) {
    return 'Message must be between 10 and 5,000 characters.';
  }
  return null;
}

function bindContactInfoListeners() {
  if (!isFirebaseConfigured()) return;

  subscribeDocument('settings', 'profile', (profile) => {
    const emailEl = document.getElementById('contactEmailDisplay');
    const phoneEl = document.getElementById('contactPhoneDisplay');
    const locationEl = document.getElementById('contactLocationDisplay');

    if (emailEl) {
      if (profile?.email) {
        emailEl.textContent = profile.email;
        emailEl.href = `mailto:${profile.email}`;
      } else {
        emailEl.textContent = 'Use the contact form';
        emailEl.removeAttribute('href');
      }
    }

    if (phoneEl) {
      if (profile?.phone) {
        phoneEl.textContent = profile.phone;
        phoneEl.href = `tel:${profile.phone.replace(/\s+/g, '')}`;
      } else {
        phoneEl.textContent = 'Available upon request';
        phoneEl.removeAttribute('href');
      }
    }

    if (locationEl) {
      locationEl.textContent = profile?.location || 'Remote / Worldwide';
    }
  });
}

function initContactForm() {
  bindContactInfoListeners();

  const form = document.getElementById('contactForm');
  if (!form) return;

  const nameInput = document.getElementById('contactName');
  const emailInput = document.getElementById('contactEmail');
  const subjectInput = document.getElementById('contactSubject');
  const messageInput = document.getElementById('contactMessage');
  const submitBtn = document.getElementById('contactSubmitBtn');
  const feedbackEl = document.getElementById('contactFormFeedback');

  const showFeedback = (type, text) => {
    if (!feedbackEl) return;
    feedbackEl.className = `alert alert-${type} mt-3 mb-0`;
    feedbackEl.textContent = text;
    feedbackEl.classList.remove('d-none');
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (feedbackEl) feedbackEl.classList.add('d-none');

    if (!isFirebaseConfigured()) {
      showFeedback('warning', 'Contact form is inactive until Firebase is configured in assets/js/firebase-config.js.');
      return;
    }

    const payload = {
      name: (nameInput?.value || '').trim(),
      email: (emailInput?.value || '').trim(),
      subject: (subjectInput?.value || '').trim(),
      message: (messageInput?.value || '').trim()
    };

    const validationError = validateContactForm(payload);
    if (validationError) {
      showFeedback('danger', validationError);
      return;
    }

    const originalHtml = submitBtn.innerHTML;
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>Sending...';

    try {
      const msgId = generateDocumentId(payload.name, 'msg');
      await setDoc(doc(db, 'messages', msgId), {
        name: payload.name,
        email: payload.email,
        subject: payload.subject,
        message: payload.message,
        read: false,
        createdAt: serverTimestamp()
      });

      form.reset();
      showFeedback('success', 'Thank you! Your message has been received and stored securely.');
    } catch (error) {
      console.error('Contact form submission failed:', error);
      showFeedback('danger', 'Unable to send your message right now. Please try again later.');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalHtml;
    }
  });
}

document.addEventListener('DOMContentLoaded', initContactForm);
