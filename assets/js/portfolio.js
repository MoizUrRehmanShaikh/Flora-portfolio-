/**
 * Public Portfolio Dynamic Runtime (Real-Time Firestore Integration)
 * ---------------------------------------------------------------------------
 * Fetches all portfolio content dynamically from Cloud Firestore using
 * onSnapshot() listeners so Admin Dashboard updates reflect immediately
 * without editing source code or redeploying.
 */

import { isFirebaseConfigured } from './firebase-config.js';
import {
  collection,
  where,
  subscribeDocument,
  subscribeCollection,
  sortByOrderAndDate,
  escapeHtml,
  sanitizeUrl
} from './firestore-service.js';

const SOCIAL_PLATFORMS = [
  { key: 'github', label: 'GitHub', icon: 'bi-github' },
  { key: 'linkedin', label: 'LinkedIn', icon: 'bi-linkedin' },
  { key: 'twitter', label: 'X / Twitter', icon: 'bi-twitter-x' },
  { key: 'website', label: 'Website', icon: 'bi-globe2' },
  { key: 'dribbble', label: 'Dribbble', icon: 'bi-dribbble' },
  { key: 'youtube', label: 'YouTube', icon: 'bi-youtube' },
  { key: 'instagram', label: 'Instagram', icon: 'bi-instagram' }
];

const state = {
  profile: null,
  hero: null,
  about: null,
  social: null,
  seo: null,
  website: null,
  projects: [],
  skills: [],
  education: [],
  experience: [],
  activeProjectCategory: 'All',
  projectSearchQuery: '',
  activeSkillType: 'all'
};

const unsubscribers = [];

function setText(selectorOrId, value, fallback = '') {
  const el = selectorOrId.startsWith('#') || selectorOrId.startsWith('.')
    ? document.querySelector(selectorOrId)
    : document.getElementById(selectorOrId);
  if (!el) return;
  const text = (value !== undefined && value !== null && String(value).trim() !== '')
    ? String(value)
    : fallback;
  el.textContent = text;
}

function setAllText(selector, value, fallback = '') {
  const text = (value !== undefined && value !== null && String(value).trim() !== '')
    ? String(value)
    : fallback;
  document.querySelectorAll(selector).forEach((el) => {
    el.textContent = text;
  });
}

function renderSocialLinks(containerSelector, socialData) {
  const containers = document.querySelectorAll(containerSelector);
  if (!containers.length) return;

  const links = SOCIAL_PLATFORMS.filter((p) => sanitizeUrl(socialData?.[p.key]));
  const html = links.length
    ? links
        .map((p) => {
          const href = sanitizeUrl(socialData[p.key]);
          return `
            <a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer"
               class="social-link-btn" aria-label="${escapeHtml(p.label)}" title="${escapeHtml(p.label)}">
              <i class="bi ${p.icon}"></i>
            </a>
          `;
        })
        .join('')
    : '<span class="small text-muted">Social profiles not configured yet.</span>';

  containers.forEach((el) => {
    el.innerHTML = html;
  });
}

function updateSeoAndBranding() {
  const website = state.website || {};
  const seo = state.seo || {};
  const profile = state.profile || {};

  const siteName = website.siteName || profile.fullName || 'Portfolio';
  const pageSuffix = document.body.dataset.pageTitle ? ` | ${document.body.dataset.pageTitle}` : '';
  const baseTitle = seo.metaTitle || website.siteTitle || `${siteName}${profile.title ? ` — ${profile.title}` : ''}`;

  document.title = document.body.dataset.pageTitle
    ? `${document.body.dataset.pageTitle} — ${siteName}`
    : baseTitle;

  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc && (seo.metaDescription || website.siteDescription)) {
    metaDesc.setAttribute('content', seo.metaDescription || website.siteDescription);
  }

  const metaKeywords = document.querySelector('meta[name="keywords"]');
  if (metaKeywords && seo.keywords) {
    metaKeywords.setAttribute('content', seo.keywords);
  }

  const faviconUrl = sanitizeUrl(website.faviconUrl);
  if (faviconUrl) {
    let iconLink = document.querySelector('link[rel="icon"]');
    if (!iconLink) {
      iconLink = document.createElement('link');
      iconLink.rel = 'icon';
      document.head.appendChild(iconLink);
    }
    iconLink.href = faviconUrl;
  }

  // Navbar branding
  setAllText('.js-brand-name', siteName, 'Portfolio');
  const logoUrl = sanitizeUrl(website.logoUrl);
  const logoImg = document.getElementById('navBrandLogo');
  const monogram = document.getElementById('navBrandMonogram');
  if (logoImg && monogram) {
    if (logoUrl) {
      logoImg.src = logoUrl;
      logoImg.alt = `${siteName} logo`;
      logoImg.classList.remove('d-none');
      monogram.classList.add('d-none');
    } else {
      const initials = siteName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join('') || 'P';
      monogram.textContent = initials;
      monogram.classList.remove('d-none');
      logoImg.classList.add('d-none');
    }
  }

  // Resume download buttons
  const resumeUrl = sanitizeUrl(profile.resumeUrl);
  document.querySelectorAll('.js-resume-btn').forEach((btn) => {
    if (resumeUrl) {
      btn.href = resumeUrl;
      btn.setAttribute('target', '_blank');
      btn.setAttribute('rel', 'noopener noreferrer');
      btn.classList.remove('disabled');
      btn.removeAttribute('aria-disabled');
      btn.title = 'Download Resume / CV';
    } else {
      btn.href = '#contact';
      btn.removeAttribute('target');
      btn.title = 'Request Resume via Contact';
    }
  });

  // Footer
  setAllText('.js-footer-text', website.footerText, 'Building reliable, clean, and user-focused digital products.');
  setAllText('.js-copyright-name', website.copyrightName || profile.fullName || siteName, 'Portfolio Owner');
  setAllText('.js-copyright-year', String(new Date().getFullYear()));
}

function renderHeroSection() {
  const hero = state.hero || {};
  const profile = state.profile || {};

  const heroHeading = document.getElementById('heroHeading');
  if (!heroHeading) return;

  heroHeading.textContent = hero.heading || profile.fullName || 'Welcome to My Portfolio';
  setText('heroSubtitle', hero.subtitle || profile.title, 'Software Developer & Designer');
  setText(
    'heroIntroduction',
    hero.introduction || profile.bio,
    'Crafting clean, performant web applications and thoughtful digital experiences.'
  );

  const primaryBtn = document.getElementById('heroPrimaryCta');
  if (primaryBtn) {
    const label = hero.primaryCtaText || 'Hire Me';
    primaryBtn.innerHTML = `<i class="bi bi-send me-2"></i>${escapeHtml(label)}`;
  }

  const secondaryBtn = document.getElementById('heroSecondaryCta');
  if (secondaryBtn) {
    const label = hero.secondaryCtaText || 'Download CV';
    secondaryBtn.innerHTML = `<i class="bi bi-download me-2"></i>${escapeHtml(label)}`;
  }

  const availabilityBadge = document.getElementById('heroAvailabilityBadge');
  if (availabilityBadge) {
    const available = profile.availableForWork !== false;
    availabilityBadge.innerHTML = available
      ? '<span class="status-dot"></span><span>Available for opportunities</span>'
      : '<span class="status-dot bg-secondary"></span><span>Currently engaged on projects</span>';
  }

  const imgUrl = sanitizeUrl(hero.heroImageUrl || profile.profileImageUrl);
  const imgEl = document.getElementById('heroProfileImage');
  const placeholderEl = document.getElementById('heroImagePlaceholder');
  if (imgEl && placeholderEl) {
    if (imgUrl) {
      imgEl.src = imgUrl;
      imgEl.alt = `${profile.fullName || 'Portfolio Owner'} profile portrait`;
      imgEl.classList.remove('d-none');
      placeholderEl.classList.add('d-none');
    } else {
      imgEl.classList.add('d-none');
      placeholderEl.classList.remove('d-none');
    }
  }
}

function renderAboutSection() {
  const about = state.about || {};
  const profile = state.profile || {};

  const bioContainer = document.getElementById('aboutBiography');
  if (!bioContainer) return;

  setText('aboutHeadline', about.headline, `About ${profile.fullName || 'Me'}`);

  const rawBio = about.biography || profile.bio || 'No biography has been added yet. Sign in to the Admin Dashboard to publish your professional story.';
  const paragraphs = String(rawBio)
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  bioContainer.innerHTML = paragraphs
    .map((p) => `<p class="text-secondary-custom mb-3">${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
    .join('');

  setText(
    'aboutBackgroundSummary',
    about.backgroundSummary,
    'Focused on modern web architecture, maintainable code, and measurable product impact.'
  );
  setText(
    'aboutEducationSummary',
    about.educationSummary,
    state.education[0]
      ? `${state.education[0].degree} — ${state.education[0].institution}`
      : 'See the Education timeline below for academic background.'
  );
  setText(
    'aboutExperienceSummary',
    about.experienceSummary,
    state.experience[0]
      ? `${state.experience[0].jobTitle} at ${state.experience[0].company}`
      : 'See the Experience timeline below for career history.'
  );

  setText('aboutStatYears', about.yearsOfExperience || `${Math.max(1, state.experience.length)}+`);
  setText('aboutStatProjects', about.projectsCompleted || `${state.projects.length || 0}+`);
  setText('aboutLocationText', profile.location, 'Remote / Worldwide');
  setText('aboutEmailText', profile.email, 'Available via Contact Form');

  const aboutImgUrl = sanitizeUrl(about.profileImageUrl || profile.profileImageUrl);
  const aboutImgEl = document.getElementById('aboutProfileImage');
  const aboutPlaceholder = document.getElementById('aboutImagePlaceholder');
  if (aboutImgEl && aboutPlaceholder) {
    if (aboutImgUrl) {
      aboutImgEl.src = aboutImgUrl;
      aboutImgEl.alt = `${profile.fullName || 'Portfolio Owner'} photo`;
      aboutImgEl.classList.remove('d-none');
      aboutPlaceholder.classList.add('d-none');
    } else {
      aboutImgEl.classList.add('d-none');
      aboutPlaceholder.classList.remove('d-none');
    }
  }
}

function renderSkillsSection() {
  const container = document.getElementById('skillsGrid');
  if (!container) return;

  const sorted = sortByOrderAndDate(state.skills);
  const filtered = state.activeSkillType === 'all'
    ? sorted
    : sorted.filter((s) => (s.skillType || 'technical') === state.activeSkillType);

  if (!filtered.length) {
    container.innerHTML = `
      <div class="col-12">
        <div class="empty-state-box">
          <i class="bi bi-layers fs-2 d-block mb-2"></i>
          <p class="mb-0">No skills published in this view yet.</p>
        </div>
      </div>
    `;
    return;
  }

  // Group by category for clean readability
  const grouped = filtered.reduce((acc, skill) => {
    const cat = skill.category || 'General';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(skill);
    return acc;
  }, {});

  container.innerHTML = Object.entries(grouped)
    .map(([category, items]) => {
      const rows = items
        .map((skill) => {
          const pct = Math.max(0, Math.min(100, Number(skill.proficiency) || 0));
          const typeLabel = skill.skillType === 'professional' ? 'Professional' : 'Technical';
          const iconClass = /^bi-[a-z0-9-]+$/i.test(skill.iconClass || '') ? skill.iconClass : 'bi-check2-circle';
          return `
            <div class="mb-3 last-mb-0">
              <div class="d-flex justify-content-between align-items-center mb-1">
                <span class="fw-semibold small d-flex align-items-center gap-2">
                  <i class="bi ${escapeHtml(iconClass)} text-accent"></i>
                  ${escapeHtml(skill.name)}
                </span>
                <span class="small text-muted-custom fw-semibold">${pct}%</span>
              </div>
              <div class="skill-progress" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="${escapeHtml(skill.name)} proficiency">
                <div class="skill-progress-bar" style="width: ${pct}%"></div>
              </div>
              <div class="text-end mt-1">
                <span class="text-muted-custom" style="font-size: 0.7rem;">${escapeHtml(typeLabel)}</span>
              </div>
            </div>
          `;
        })
        .join('');

      return `
        <div class="col-md-6 col-lg-4 fade-in-up">
          <div class="clean-card skill-card">
            <div class="d-flex align-items-center justify-content-between mb-3 pb-2 border-bottom">
              <h5 class="h6 mb-0 fw-bold">${escapeHtml(category)}</h5>
              <span class="skill-category-badge">${items.length}</span>
            </div>
            ${rows}
          </div>
        </div>
      `;
    })
    .join('');
}

function renderProjectFilters(projects) {
  const filterWrap = document.getElementById('projectFilterPills');
  if (!filterWrap) return;

  const categories = ['All', ...new Set(projects.map((p) => p.category).filter(Boolean))];
  if (!categories.includes(state.activeProjectCategory)) {
    state.activeProjectCategory = 'All';
  }

  filterWrap.innerHTML = categories
    .map((cat) => {
      const activeClass = cat === state.activeProjectCategory ? 'active' : '';
      return `<button type="button" class="filter-pill ${activeClass}" data-category="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`;
    })
    .join('');

  filterWrap.querySelectorAll('.filter-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeProjectCategory = btn.dataset.category || 'All';
      renderProjectsSection();
    });
  });
}

function openProjectModal(projectId) {
  const project = state.projects.find((p) => p.id === projectId);
  const modalEl = document.getElementById('projectDetailModal');
  if (!project || !modalEl || !window.bootstrap?.Modal) return;

  const imgUrl = sanitizeUrl(project.imageUrl);
  const githubUrl = sanitizeUrl(project.githubUrl);
  const liveUrl = sanitizeUrl(project.liveUrl);

  document.getElementById('modalProjectTitle').textContent = project.title || 'Project Details';
  document.getElementById('modalProjectCategory').textContent = project.category || 'Project';
  document.getElementById('modalProjectDescription').textContent = project.description || '';

  const featuredBadge = document.getElementById('modalProjectFeatured');
  if (featuredBadge) featuredBadge.classList.toggle('d-none', !project.featured);

  const imgWrap = document.getElementById('modalProjectImageWrap');
  const imgEl = document.getElementById('modalProjectImage');
  if (imgWrap && imgEl) {
    if (imgUrl) {
      imgEl.src = imgUrl;
      imgEl.alt = project.title || 'Project preview';
      imgWrap.classList.remove('d-none');
    } else {
      imgWrap.classList.add('d-none');
    }
  }

  const techWrap = document.getElementById('modalProjectTechnologies');
  if (techWrap) {
    const techs = Array.isArray(project.technologies) ? project.technologies : [];
    techWrap.innerHTML = techs.map((t) => `<span class="tech-tag">${escapeHtml(t)}</span>`).join('');
  }

  const githubBtn = document.getElementById('modalProjectGithubBtn');
  if (githubBtn) {
    githubBtn.classList.toggle('d-none', !githubUrl);
    if (githubUrl) githubBtn.href = githubUrl;
  }

  const liveBtn = document.getElementById('modalProjectLiveBtn');
  if (liveBtn) {
    liveBtn.classList.toggle('d-none', !liveUrl);
    if (liveUrl) liveBtn.href = liveUrl;
  }

  window.bootstrap.Modal.getOrCreateInstance(modalEl).show();
}

function renderProjectsSection() {
  const container = document.getElementById('projectsGrid');
  if (!container) return;

  // Sort: featured first, then displayOrder / createdAt
  const sorted = [...state.projects].sort((a, b) => {
    if (Boolean(a.featured) !== Boolean(b.featured)) {
      return a.featured ? -1 : 1;
    }
    return sortByOrderAndDate([a, b])[0] === a ? -1 : 1;
  });

  renderProjectFilters(sorted);

  const limit = Number(container.dataset.limit || 0);
  const queryText = state.projectSearchQuery.trim().toLowerCase();

  let filtered = sorted.filter((p) => {
    const matchesCat = state.activeProjectCategory === 'All' || p.category === state.activeProjectCategory;
    if (!matchesCat) return false;
    if (!queryText) return true;
    const haystack = [
      p.title,
      p.description,
      p.category,
      ...(Array.isArray(p.technologies) ? p.technologies : [])
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(queryText);
  });

  if (limit > 0 && filtered.length > limit) {
    filtered = filtered.slice(0, limit);
  }

  const countBadge = document.getElementById('projectsCountLabel');
  if (countBadge) {
    countBadge.textContent = `${filtered.length} ${filtered.length === 1 ? 'project' : 'projects'}`;
  }

  if (!filtered.length) {
    container.innerHTML = `
      <div class="col-12">
        <div class="empty-state-box">
          <i class="bi bi-folder2-open fs-2 d-block mb-2"></i>
          <p class="mb-0">No published projects match your filter yet.</p>
        </div>
      </div>
    `;
    return;
  }

  container.innerHTML = filtered
    .map((project) => {
      const imgUrl = sanitizeUrl(project.imageUrl);
      const githubUrl = sanitizeUrl(project.githubUrl);
      const liveUrl = sanitizeUrl(project.liveUrl);
      const techs = Array.isArray(project.technologies) ? project.technologies : [];

      return `
        <div class="col-md-6 col-lg-4 fade-in-up">
          <article class="clean-card clean-card-hover project-card">
            <div class="project-thumb-wrap">
              ${
                imgUrl
                  ? `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(project.title)}" class="project-thumb" loading="lazy">`
                  : `<div class="w-100 h-100 d-flex align-items-center justify-content-center text-muted"><i class="bi bi-image fs-1"></i></div>`
              }
              ${
                project.featured
                  ? '<span class="project-featured-badge"><i class="bi bi-star-fill me-1"></i>Featured</span>'
                  : ''
              }
            </div>
            <div class="p-4 d-flex flex-column flex-grow-1">
              <div class="d-flex align-items-center justify-content-between gap-2 mb-2">
                <span class="small fw-semibold text-accent">${escapeHtml(project.category || 'Project')}</span>
              </div>
              <h3 class="h5 fw-bold mb-2">${escapeHtml(project.title)}</h3>
              <p class="text-secondary-custom small mb-3 flex-grow-1" style="display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;">
                ${escapeHtml(project.description)}
              </p>
              <div class="d-flex flex-wrap gap-1 mb-3">
                ${techs.slice(0, 5).map((t) => `<span class="tech-tag">${escapeHtml(t)}</span>`).join('')}
                ${techs.length > 5 ? `<span class="tech-tag">+${techs.length - 5}</span>` : ''}
              </div>
              <div class="d-flex align-items-center justify-content-between gap-2 pt-3 border-top">
                <div class="d-flex gap-2">
                  ${
                    githubUrl
                      ? `<a href="${escapeHtml(githubUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-outline-dark"><i class="bi bi-github me-1"></i>Code</a>`
                      : ''
                  }
                  ${
                    liveUrl
                      ? `<a href="${escapeHtml(liveUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-primary"><i class="bi bi-box-arrow-up-right me-1"></i>Live</a>`
                      : ''
                  }
                </div>
                <button type="button" class="btn btn-sm btn-link text-decoration-none fw-semibold px-1 js-project-details-btn" data-project-id="${escapeHtml(project.id)}">
                  Details <i class="bi bi-arrow-right"></i>
                </button>
              </div>
            </div>
          </article>
        </div>
      `;
    })
    .join('');

  container.querySelectorAll('.js-project-details-btn').forEach((btn) => {
    btn.addEventListener('click', () => openProjectModal(btn.dataset.projectId));
  });
}

function renderExperienceSection() {
  const container = document.getElementById('experienceTimeline');
  if (!container) return;

  const sorted = sortByOrderAndDate(state.experience);
  if (!sorted.length) {
    container.innerHTML = `
      <div class="empty-state-box">
        <i class="bi bi-briefcase fs-2 d-block mb-2"></i>
        <p class="mb-0">No work experience records added yet.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="timeline-list">
      ${sorted
        .map((exp) => {
          const period = `${exp.startDate || ''} — ${exp.isCurrent ? 'Present' : (exp.endDate || 'Present')}`;
          return `
            <div class="timeline-item fade-in-up">
              <span class="timeline-dot"></span>
              <div class="clean-card p-4">
                <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
                  <div>
                    <h4 class="h5 fw-bold mb-1">${escapeHtml(exp.jobTitle)}</h4>
                    <div class="fw-semibold text-secondary-custom">
                      ${escapeHtml(exp.company)}
                      ${exp.location ? `<span class="text-muted-custom fw-normal"> · ${escapeHtml(exp.location)}</span>` : ''}
                      ${exp.employmentType ? `<span class="badge bg-light text-dark border ms-1">${escapeHtml(exp.employmentType)}</span>` : ''}
                    </div>
                  </div>
                  <span class="timeline-period">${escapeHtml(period)}</span>
                </div>
                <p class="text-secondary-custom small mb-0">${escapeHtml(exp.description).replace(/\n/g, '<br>')}</p>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

function renderEducationSection() {
  const container = document.getElementById('educationTimeline');
  if (!container) return;

  const sorted = sortByOrderAndDate(state.education);
  if (!sorted.length) {
    container.innerHTML = `
      <div class="empty-state-box">
        <i class="bi bi-mortarboard fs-2 d-block mb-2"></i>
        <p class="mb-0">No education records added yet.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="timeline-list">
      ${sorted
        .map((edu) => {
          const period = `${edu.startYear || ''} — ${edu.isCurrent ? 'Present' : (edu.endYear || '')}`;
          return `
            <div class="timeline-item fade-in-up">
              <span class="timeline-dot"></span>
              <div class="clean-card p-4">
                <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
                  <div>
                    <h4 class="h5 fw-bold mb-1">${escapeHtml(edu.degree)}${edu.fieldOfStudy ? ` in ${escapeHtml(edu.fieldOfStudy)}` : ''}</h4>
                    <div class="fw-semibold text-secondary-custom">${escapeHtml(edu.institution)}</div>
                  </div>
                  <div class="d-flex align-items-center gap-2">
                    ${edu.isCurrent ? '<span class="badge bg-success-subtle text-success border border-success-subtle">Currently Studying</span>' : ''}
                    <span class="timeline-period">${escapeHtml(period)}</span>
                  </div>
                </div>
                ${edu.description ? `<p class="text-secondary-custom small mb-0">${escapeHtml(edu.description).replace(/\n/g, '<br>')}</p>` : ''}
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

function bindInteractiveControls() {
  // Skill type filter buttons
  document.querySelectorAll('[data-skill-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-skill-filter]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.activeSkillType = btn.dataset.skillFilter || 'all';
      renderSkillsSection();
    });
  });

  // Project search input (on projects.html)
  const searchInput = document.getElementById('projectSearchInput');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      state.projectSearchQuery = e.target.value || '';
      renderProjectsSection();
    });
  }

  // Navbar shadow on scroll
  const navbar = document.querySelector('.site-navbar');
  if (navbar) {
    window.addEventListener('scroll', () => {
      navbar.classList.toggle('scrolled', window.scrollY > 12);
    });
  }
}

function showSetupNoticeIfNeeded() {
  if (isFirebaseConfigured()) return false;

  const mainEl = document.querySelector('main');
  if (mainEl) {
    const notice = document.createElement('div');
    notice.className = 'container mt-4';
    notice.innerHTML = `
      <div class="alert alert-warning border d-flex align-items-start gap-3 mb-0" role="alert">
        <i class="bi bi-exclamation-triangle-fill fs-5 mt-1"></i>
        <div>
          <strong>Firebase Configuration Required:</strong>
          Update <code>assets/js/firebase-config.js</code> with your Firebase Web App credentials
          and deploy <code>firestore.rules</code> to load live portfolio data.
        </div>
      </div>
    `;
    mainEl.prepend(notice);
  }

  updateSeoAndBranding();
  renderHeroSection();
  renderAboutSection();
  renderSkillsSection();
  renderProjectsSection();
  renderExperienceSection();
  renderEducationSection();
  renderSocialLinks('.js-social-links', {});
  return true;
}

function initRealtimeListeners() {
  unsubscribers.push(
    subscribeDocument('settings', 'profile', (data) => {
      state.profile = data;
      updateSeoAndBranding();
      renderHeroSection();
      renderAboutSection();
    }),
    subscribeDocument('settings', 'hero', (data) => {
      state.hero = data;
      renderHeroSection();
    }),
    subscribeDocument('settings', 'about', (data) => {
      state.about = data;
      renderAboutSection();
    }),
    subscribeDocument('settings', 'social', (data) => {
      state.social = data;
      renderSocialLinks('.js-social-links', data);
    }),
    subscribeDocument('settings', 'seo', (data) => {
      state.seo = data;
      updateSeoAndBranding();
    }),
    subscribeDocument('settings', 'website', (data) => {
      state.website = data;
      updateSeoAndBranding();
    })
  );

  // Only subscribe to published projects on the public portfolio
  if (document.getElementById('projectsGrid')) {
    unsubscribers.push(
      subscribeCollection(
        'projects',
        [where('published', '==', true)],
        (items) => {
          state.projects = items;
          renderProjectsSection();
          renderAboutSection();
        },
        () => {
          const grid = document.getElementById('projectsGrid');
          if (grid) {
            grid.innerHTML = '<div class="col-12"><div class="alert alert-danger">Unable to load projects from Firestore. Check your Firebase rules and connection.</div></div>';
          }
        }
      )
    );
  }

  if (document.getElementById('skillsGrid')) {
    unsubscribers.push(
      subscribeCollection('skills', [], (items) => {
        state.skills = items;
        renderSkillsSection();
      })
    );
  }

  if (document.getElementById('experienceTimeline')) {
    unsubscribers.push(
      subscribeCollection('experience', [], (items) => {
        state.experience = items;
        renderExperienceSection();
        renderAboutSection();
      })
    );
  }

  if (document.getElementById('educationTimeline')) {
    unsubscribers.push(
      subscribeCollection('education', [], (items) => {
        state.education = items;
        renderEducationSection();
        renderAboutSection();
      })
    );
  }
}

function initPortfolio() {
  bindInteractiveControls();
  if (showSetupNoticeIfNeeded()) return;
  initRealtimeListeners();

  window.addEventListener('beforeunload', () => {
    unsubscribers.forEach((unsub) => typeof unsub === 'function' && unsub());
  });
}

document.addEventListener('DOMContentLoaded', initPortfolio);
