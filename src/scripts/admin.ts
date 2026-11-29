import { defaultContent } from '../lib/content';
import { contentSchema, imageSchema } from '../../shared/content.mjs';
import { imageUrl } from '../lib/images';
import type { Auth, UserCredential } from 'firebase/auth';

type Section = 'projects' | 'members' | 'events' | 'notices' | 'slides' | 'stats' | 'site';
type Row = Record<string, string>;
type Field = { key: string; label: string; type?: 'textarea' | 'image' | 'email' | 'url' | 'date' | 'icon' | 'visibility'; optional?: boolean };
const descriptions: Record<Section, { title: string; single: string; help: string; max: number; fields: Field[] }> = {
  notices: { title: 'Notices', single: 'notice', help: 'Share announcements with your visitors. Save a draft, then publish to update the notice board.', max: 30, fields: [ { key: 'title', label: 'Notice title' }, { key: 'iso', label: 'Notice date', type: 'date' }, { key: 'body', label: 'Notice details', type: 'textarea' }, { key: 'visibility', label: 'Visibility after publishing', type: 'visibility' }, { key: 'link', label: 'Optional HTTPS link', type: 'url', optional: true }, { key: 'linkLabel', label: 'Link button label' } ] },
  projects: { title: 'Projects', single: 'project', help: 'Show the ideas your team is bringing to life.', max: 24, fields: [ { key: 'title', label: 'Project title' }, { key: 'category', label: 'Category' }, { key: 'image', label: 'Project image', type: 'image' }, { key: 'description', label: 'Short description', type: 'textarea' }, { key: 'detail', label: 'Project details', type: 'textarea' } ] },
  members: { title: 'Team members', single: 'member', help: 'Introduce the people behind GATRIX.', max: 60, fields: [ { key: 'name', label: 'Full name' }, { key: 'role', label: 'Team role' }, { key: 'image', label: 'Profile photo', type: 'image' } ] },
  events: { title: 'Events', single: 'event', help: 'Keep workshops, competitions, and memories up to date.', max: 24, fields: [ { key: 'title', label: 'Event title' }, { key: 'iso', label: 'Event date', type: 'date' }, { key: 'image', label: 'Event photo', type: 'image' }, { key: 'description', label: 'Short description', type: 'textarea' }, { key: 'detail', label: 'Event details', type: 'textarea' } ] },
  slides: { title: 'Hero memories', single: 'memory', help: 'Arrange the moments in your homepage slideshow.', max: 8, fields: [ { key: 'title', label: 'Memory title' }, { key: 'alt', label: 'Image description for accessibility' }, { key: 'image', label: 'Hero image', type: 'image' } ] },
  stats: { title: 'Statistics', single: 'statistic', help: 'Keep these four highlights accurate.', max: 4, fields: [ { key: 'value', label: 'Value (for example, 20+)' }, { key: 'label', label: 'Label' }, { key: 'icon', label: 'Icon', type: 'icon' } ] },
  site: { title: 'Site settings', single: 'setting', help: 'Your introduction, contact details, and team story.', max: 1, fields: [ { key: 'name', label: 'Team name' }, { key: 'tagline', label: 'Tagline' }, { key: 'description', label: 'Team description', type: 'textarea' }, { key: 'github', label: 'GitHub URL', type: 'url' }, { key: 'contactEmail', label: 'Contact email', type: 'email', optional: true }, { key: 'joinUrl', label: 'Recruitment / join URL', type: 'url', optional: true }, { key: 'heroDescription', label: 'Hero introduction', type: 'textarea' }, { key: 'aboutTitle', label: 'About heading' }, { key: 'aboutDescription', label: 'About description', type: 'textarea' }, { key: 'aboutImage', label: 'About image', type: 'image' }, { key: 'storyTitle', label: 'Story heading' }, { key: 'storyBody', label: 'Our story', type: 'textarea' }, { key: 'moreMembers', label: 'Additional member count (for example, +16)' } ] },
};
const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
let content = structuredClone(defaultContent), section: Section = 'projects', revision = 0, dirty = false, preview = false, busy = false;
let auth: Auth;
let googleSignIn: (() => Promise<UserCredential>) | undefined;
let operationVersion = 0;
const config = {
  apiKey: import.meta.env.PUBLIC_FIREBASE_API_KEY,
  authDomain: import.meta.env.PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.PUBLIC_FIREBASE_PROJECT_ID,
  appId: import.meta.env.PUBLIC_FIREBASE_APP_ID,
};
const configured = Object.values(config).every(Boolean);
function message(text: string, error = false) { $('#status').textContent = text; $('#status').dataset.error = String(error); }
function controls() {
  $('#save').toggleAttribute('disabled', busy || preview || !dirty);
  $('#publish').toggleAttribute('disabled', busy || preview || dirty || revision === 0);
  $('#reload').toggleAttribute('disabled', busy || preview);
  $('#export').toggleAttribute('disabled', busy);
  $('#add').toggleAttribute('disabled', busy || rows().length >= descriptions[section].max);
  $('#login-form').querySelectorAll('button,input').forEach(el => (el as HTMLButtonElement).disabled = busy);
  $<HTMLButtonElement>('#google-login').disabled = busy || !googleSignIn;
  $<HTMLButtonElement>('#reset-password').disabled = busy || !auth;
  $<HTMLButtonElement>('#logout').disabled = busy;
  $('#records').querySelectorAll('button,input,textarea,select').forEach(el => {
    (el as HTMLInputElement).disabled = busy || (el instanceof HTMLButtonElement && el.dataset.upload === 'true' && preview);
  });
}
function setBusy(value: boolean) { busy = value; controls(); }
function markDirty() { dirty = true; $('#mode-notice').textContent = preview ? 'Editor preview · Changes stay in memory. Connect Firebase to save or publish. You can export your draft as JSON.' : 'Unsaved changes · Save your draft before publishing.'; $('#mode-notice').hidden = false; controls(); }
function rows(): Row[] { return section === 'site' ? [content.site] : content[section] as unknown as Row[]; }
function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') { const el = document.createElement(tag); el.className = className; el.textContent = text; return el; }
function summary() {
  const root = $('#summary'); root.replaceChildren();
  for (const key of ['projects', 'members', 'events', 'slides'] as const) {
    const card = element('div', 'summary-card'); card.append(element('span', '', descriptions[key].title), element('strong', '', String(content[key].length))); root.append(card);
  }
}
function action(text: string, run: () => void, disabled = false) { const button = element('button', 'button quiet', text); button.type = 'button'; button.disabled = disabled; button.addEventListener('click', run); return button; }
function updateImage(img: HTMLImageElement, value: string) { if (imageSchema.safeParse(value).success) { img.src = imageUrl(value, 400); img.hidden = false; } else { img.removeAttribute('src'); img.hidden = true; } }
function fieldsFor(row: Row, index: number, heading?: HTMLElement, thumbnail?: HTMLImageElement) {
  const fields = element('div', 'fields');
  for (const field of descriptions[section].fields) {
    const label = element('label', field.type === 'textarea' || field.type === 'image' ? 'field-wide' : '', field.label);
    const control = field.type === 'textarea' ? element('textarea') : field.type === 'icon' || field.type === 'visibility' ? element('select') : element('input');
    control.id = `${section}-${index}-${field.key}`;
    label.htmlFor = control.id;
    if (control instanceof HTMLInputElement) control.type = ['email', 'url', 'date'].includes(field.type ?? '') ? field.type! : 'text';
    if (control instanceof HTMLSelectElement) {
      const options = field.type === 'visibility' ? [['visible', 'Visible on website'], ['hidden', 'Hidden from website']] : ['trophy', 'box', 'calendar', 'star', 'users', 'rocket'].map(icon => [icon, icon]);
      for (const [value, text] of options) { const option = element('option', '', text); option.value = value; control.append(option); }
    }
    control.value = row[field.key] ?? ''; control.required = !field.optional;
    if (!(control instanceof HTMLSelectElement)) control.maxLength = field.type === 'textarea' ? 4000 : field.type === 'image' || field.type === 'url' ? 2000 : field.type === 'email' ? 254 : 140;
    control.addEventListener('input', () => {
      row[field.key] = control.value;
      if (field.key === 'iso') {
        const selectedDate = new Date(`${control.value}T00:00:00Z`);
        row.date = Number.isFinite(selectedDate.getTime())
          ? selectedDate.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric', timeZone: 'UTC' })
          : '';
      }
      if (heading && ['title', 'name', 'label'].includes(field.key)) heading.textContent = control.value || `Untitled ${descriptions[section].single}`;
      if (field.type === 'image' && thumbnail) updateImage(thumbnail, control.value);
      markDirty();
    });
    label.append(control);
    if (field.type === 'image') {
      const img = element('img', 'image-preview'); img.alt = 'Selected image preview'; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer'; updateImage(img, row[field.key]);
      control.addEventListener('input', () => updateImage(img, control.value));
      const help = element('span', 'image-help', 'Use a local asset name or a Cloudinary image URL. Upload JPEG, PNG, WebP, or AVIF, up to 10 MB.');
      const uploadRow = element('div', 'upload-row');
      const file = element('input'); file.type = 'file'; file.accept = 'image/jpeg,image/png,image/webp,image/avif'; file.setAttribute('aria-label', `Choose file for ${field.label}`);
      const upload = action('Upload image', () => { void uploadImage(file, control as HTMLInputElement); }); upload.dataset.upload = 'true'; upload.disabled = preview;
      uploadRow.append(file, upload); label.append(help, img, uploadRow);
    }
    fields.append(label);
  }
  return fields;
}
function render() {
  const metadata = descriptions[section];
  $('#section-title').textContent = metadata.title; $('#section-description').textContent = metadata.help;
  $('#add').hidden = section === 'site' || section === 'stats'; $('#add').textContent = `Add ${metadata.single}`;
  document.querySelectorAll<HTMLButtonElement>('[data-section]').forEach(button => { if (button.dataset.section === section) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current'); });
  const root = $('#records'); root.replaceChildren();
  rows().forEach((row, index) => {
    if (section === 'site') { root.append(fieldsFor(row, index)); return; }
    const record = element('details', 'record'); const header = element('summary');
    const img = row.image ? element('img') : undefined;
    if (img) { img.alt = ''; img.loading = 'lazy'; updateImage(img, row.image); header.append(img); }
    const title = element('h3', '', row.title || row.name || row.label || `Untitled ${metadata.single}`);
    const titleWrap = element('div'); titleWrap.append(title, element('p', '', row.category || row.role || row.date || row.alt || row.value || '')); header.append(titleWrap); record.append(header);
    const body = element('div', 'record-body'); body.append(fieldsFor(row, index, title, img));
    const actions = element('div', 'record-actions');
    if (section !== 'stats') {
      if (index > 0) actions.append(action('Move up', () => { const list = rows(); [list[index - 1], list[index]] = [list[index], list[index - 1]]; markDirty(); render(); }));
      if (index < rows().length - 1) actions.append(action('Move down', () => { const list = rows(); [list[index + 1], list[index]] = [list[index], list[index + 1]]; markDirty(); render(); }));
      if (section !== 'slides' || rows().length > 1) actions.append(action('Remove', () => confirmRemove(index)));
    }
    body.append(actions); record.append(body); root.append(record);
  });
  if (!rows().length) { const empty = element('div', 'empty'); empty.append(element('h3', '', `No ${metadata.title.toLowerCase()} yet`), element('p', '', `Add your first ${metadata.single} to get started.`)); root.append(empty); }
  summary(); controls();
}
let deleteIndex = -1;
function confirmRemove(index: number) { deleteIndex = index; $<HTMLDialogElement>('#delete-dialog').showModal(); }
// Explicit casts keep dialog methods typed while the generic DOM helper stays small.
const deleteDialog = $<HTMLDialogElement>('#delete-dialog');
$('#cancel-delete').addEventListener('click', () => deleteDialog.close());
$('#confirm-delete').addEventListener('click', () => { if (deleteIndex >= 0 && section !== 'site' && section !== 'stats') { rows().splice(deleteIndex, 1); markDirty(); render(); } deleteDialog.close(); deleteIndex = -1; });
function validate() {
  const result = contentSchema.safeParse(content);
  if (!result.success) { message(result.error.issues.slice(0, 5).map(issue => `${issue.path.join(' › ')}: ${issue.message}`).join('\n'), true); return null; }
  return result.data;
}
function errorText(error: unknown) {
  const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') return 'Email or password is incorrect.';
  if (code === 'auth/too-many-requests') return 'Too many attempts. Please try again later.';
  if (code === 'auth/network-request-failed') return 'Connection failed. Check your internet connection.';
  if (code === 'auth/popup-blocked') return 'Allow pop-ups for this website, then try Google sign-in again.';
  if (code === 'auth/unauthorized-domain') return 'Add this website domain to Firebase Authentication → Settings → Authorized domains.';
  if (code === 'auth/operation-not-allowed') return 'Enable Google sign-in in Firebase Authentication → Sign-in method.';
  if (code === 'auth/account-exists-with-different-credential') return 'This email already uses another sign-in method. Sign in with that method first.';
  if (code === 'aborted') return 'Another admin changed the draft. Export your changes, then reload the draft.';
  if (code === 'permission-denied') return 'Access denied. This account is not an approved administrator.';
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}
async function call<T>(action: string, data: unknown = {}): Promise<T> {
  if (!auth?.currentUser) throw new Error('Sign in to continue.');
  const token = await auth.currentUser.getIdToken();
  const response = await fetch('/api/admin', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ action, data }), signal: AbortSignal.timeout(30000) });
  if (!(response.headers.get('content-type') ?? '').includes('application/json')) throw new Error('Admin API is unavailable. Deploy the latest code to Vercel or use vercel dev locally.');
  const result = await response.json();
  if (!response.ok || result.error) throw Object.assign(new Error(result.error?.message ?? 'Admin request failed.'), { code: result.error?.code });
  return result.data as T;
}
async function loadDraft() {
  const snapshot = await call<{ content: unknown; revision: number }>('getDraft');
  content = snapshot.content ? contentSchema.parse(snapshot.content) : structuredClone(defaultContent);
  revision = snapshot.revision; dirty = !snapshot.content; render();
  $('#mode-notice').hidden = false;
  $('#mode-notice').textContent = dirty ? 'Start with the current reference content. Save your first draft, then publish when ready.' : `Draft revision ${revision} loaded. Your changes stay private until you publish.`;
}
async function uploadImage(fileInput: HTMLInputElement, target: HTMLInputElement) {
  if (preview || !auth?.currentUser) return;
  const file = fileInput.files?.[0];
  if (!file) { message('Choose an image first.', true); return; }
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.type) || file.size > 10 * 1024 * 1024) { message('Choose a JPEG, PNG, WebP, or AVIF image smaller than 10 MB.', true); return; }
  setBusy(true); message('Uploading image…');
  try {
    const params = await call<Record<string, string>>('signImageUpload');
    const form = new FormData(); form.append('file', file);
    for (const [key, value] of Object.entries(params)) if (key !== 'cloud_name') form.append(key, value);
    const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(params.cloud_name)}/image/upload`, { method: 'POST', body: form, signal: AbortSignal.timeout(90000) });
    const result = await response.json();
    if (!response.ok || !imageSchema.safeParse(result.secure_url).success) throw new Error('Image upload failed. Check Cloudinary configuration and try again.');
    target.value = result.secure_url; target.dispatchEvent(new Event('input', { bubbles: true })); fileInput.value = ''; message('Image uploaded. Save the draft to keep this selection.');
  } catch (error) { message(errorText(error), true); } finally { setBusy(false); }
}
$('#add').addEventListener('click', () => {
  if (section === 'site' || section === 'stats' || rows().length >= descriptions[section].max) return;
  const row: Row = {};
  for (const field of descriptions[section].fields) row[field.key] = field.type === 'image' ? 'robot-lab' : '';
  if (section === 'events' || section === 'notices') { row.iso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); row.date = new Date(`${row.iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric', timeZone: 'UTC' }); }
  if (section === 'notices') { row.visibility = 'visible'; row.linkLabel = 'Learn more'; }
  rows().push(row); markDirty(); render(); const last = $('#records').lastElementChild as HTMLDetailsElement; last.open = true; last.querySelector('input')?.focus();
});
document.querySelectorAll<HTMLButtonElement>('[data-section]').forEach(button => button.addEventListener('click', () => { if (!busy) { section = button.dataset.section as Section; render(); } }));
$('#explore').addEventListener('click', () => { preview = true; $('#setup').hidden = true; $('#workspace').hidden = false; $('#mode-notice').hidden = false; markDirty(); render(); });
$('#export').addEventListener('click', () => { const data = validate(); if (!data) return; const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })); const link = element('a'); link.href = url; link.download = `gatrix-draft-${new Date().toISOString().slice(0,10)}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); message('Draft exported.'); });
$('#save').addEventListener('click', async () => {
  if (preview || busy) return; const data = validate(); if (!data) return;
  setBusy(true); message('Saving draft…');
  try { const result = await call<{ revision: number }>('saveDraft', { content: data, revision }); revision = result.revision; content = data; dirty = false; $('#mode-notice').textContent = `Draft revision ${revision} saved. Publish when you are ready.`; message('Draft saved. The live site has not changed.'); } catch (error) { message(errorText(error), true); } finally { setBusy(false); }
});
$('#reload').addEventListener('click', async () => { if (preview || busy || (dirty && !window.confirm('Discard unsaved edits and reload the saved draft?'))) return; setBusy(true); try { await loadDraft(); message('Saved draft loaded.'); } catch (error) { message(errorText(error), true); } finally { setBusy(false); } });
const confirmDialog = $<HTMLDialogElement>('#confirm-dialog');
$('#publish').addEventListener('click', () => { if (!preview && !busy && !dirty && revision > 0) confirmDialog.showModal(); });
$('#cancel-publish').addEventListener('click', () => confirmDialog.close());
$('#confirm-publish').addEventListener('click', async () => {
  confirmDialog.close(); if (preview || busy || dirty) return; setBusy(true); message('Publishing saved draft…');
  try { const result = await call<{ deploymentRequested: boolean }>('publishContent', { revision }); message(result.deploymentRequested ? 'Published snapshot saved. Website build requested; check your host for deployment completion.' : 'Snapshot saved, but the deployment request failed. Check the deployment hook, then publish again.', !result.deploymentRequested); } catch (error) { message(errorText(error), true); } finally { setBusy(false); }
});
$('#login-form').addEventListener('submit', async event => {
  event.preventDefault(); if (!auth || busy) return; const form = new FormData(event.currentTarget as HTMLFormElement); setBusy(true); message('Signing in…');
  try { const { signInWithEmailAndPassword } = await import('firebase/auth'); await signInWithEmailAndPassword(auth, String(form.get('email')).trim(), String(form.get('password'))); $<HTMLFormElement>('#login-form').reset(); } catch (error) { message(errorText(error), true); } finally { setBusy(false); }
});
$('#google-login').addEventListener('click', async () => {
  if (!googleSignIn || busy) return;
  setBusy(true); message('Opening Google sign-in…');
  try {
    await googleSignIn();
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') message('Google sign-in cancelled.');
    else message(errorText(error), true);
  } finally { setBusy(false); }
});
$('#reset-password').addEventListener('click', async () => {
  const email = $<HTMLInputElement>('input[name="email"]'); if (!email.value || !email.checkValidity()) { email.reportValidity(); message('Enter your email address first.', true); return; }
  if (busy) return; setBusy(true);
  try { const { sendPasswordResetEmail } = await import('firebase/auth'); await sendPasswordResetEmail(auth, email.value.trim()); message('If this account exists, a password reset email has been sent.'); } catch { message('Could not request a password reset. Please try again later.', true); } finally { setBusy(false); }
});
$('#logout').addEventListener('click', async () => {
  if (busy || !auth || (dirty && !window.confirm('Sign out and discard unsaved changes?'))) return;
  setBusy(true);
  try { const { signOut } = await import('firebase/auth'); await signOut(auth); }
  catch (error) { message(errorText(error), true); }
  finally { setBusy(false); }
});
window.addEventListener('beforeunload', event => { if (dirty && !preview) event.preventDefault(); });
async function init() {
  if (!configured) { $('#setup').hidden = false; return; }
  $('#login').hidden = false; message('Connecting securely…');
  try {
    const [{ initializeApp }, authSdk] = await Promise.all([import('firebase/app'), import('firebase/auth')]);
    const app = initializeApp(config); auth = authSdk.getAuth(app);
    await authSdk.setPersistence(auth, authSdk.browserSessionPersistence);
    const googleProvider = new authSdk.GoogleAuthProvider();
    googleProvider.setCustomParameters({ prompt: 'select_account' });
    googleSignIn = () => authSdk.signInWithPopup(auth, googleProvider);
    controls();
    authSdk.onAuthStateChanged(auth, async user => {
      const operation = ++operationVersion; $('#workspace').hidden = true; $('#logout').hidden = !user; $('#login').hidden = !!user; dirty = false;
      if (!user) { content = structuredClone(defaultContent); revision = 0; $('#records').replaceChildren(); setBusy(false); message(''); return; }
      setBusy(true);
      try {
        await user.getIdToken(true); if (operation !== operationVersion) return;
        await loadDraft(); if (operation !== operationVersion) return;
        $('#identity').textContent = `Signed in as ${user.email ?? 'administrator'}`; $('#workspace').hidden = false; message('');
      } catch (error) { message(errorText(error), true); } finally { if (operation === operationVersion) setBusy(false); }
    });
  } catch (error) { message(errorText(error), true); }
}
void init();
