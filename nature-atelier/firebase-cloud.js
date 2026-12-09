'use strict';

import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  onAuthStateChanged,
  signOut as fbSignOut,
  setPersistence,
  browserLocalPersistence
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  increment
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
import {
  getStorage,
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-storage.js';

export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyC9CHODjnEN5Lja3kVwtGWSXP_M5BDxCyM',
  authDomain: 'nature-atelier.firebaseapp.com',
  projectId: 'nature-atelier',
  storageBucket: 'nature-atelier.firebasestorage.app',
  messagingSenderId: '802156515776',
  appId: '1:802156515776:web:5fca58c5033370a4147825'
};

const app = initializeApp(FIREBASE_CONFIG);
const auth = getAuth(app);
const firestore = getFirestore(app);
const storage = getStorage(app);
const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: 'select_account' });

setPersistence(auth, browserLocalPersistence).catch(() => {});

let currentUser = null;

export function getCurrentUser() {
  return currentUser;
}

export function observeAuth(callback) {
  getRedirectResult(auth).catch(() => {});
  return onAuthStateChanged(auth, (user) => {
    currentUser = user || null;
    callback(currentUser);
  });
}

export async function signInWithGoogle() {
  try {
    const res = await signInWithPopup(auth, provider);
    currentUser = res.user;
    return res.user;
  } catch (err) {
    // On some mobile webviews/Safari where popups are blocked, fall back to redirect
    if (err?.code === 'auth/popup-blocked' || err?.code === 'auth/operation-not-supported-in-this-environment') {
      await signInWithRedirect(auth, provider);
      return null;
    }
    throw err;
  }
}

export async function signOutFirebase() {
  await fbSignOut(auth);
  currentUser = null;
}

function requireUid() {
  if (!currentUser?.uid) throw new Error('請先登入 Google 帳號');
  return currentUser.uid;
}

function extFromMime(mime) {
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  if (mime === 'image/gif') return 'gif';
  return 'jpg';
}

export async function loadAllFirebasePhotos() {
  const uid = requireUid();
  const snap = await getDocs(collection(firestore, 'users', uid, 'photos'));
  const list = [];
  snap.forEach((d) => {
    const data = d.data();
    if (data && data.id) list.push(data);
  });
  return list;
}

export async function uploadFirebasePhoto(photoMeta, originalBlob, thumbBlob, aiThumbDataUrl = '') {
  const uid = requireUid();
  const ext = extFromMime(photoMeta.type || originalBlob.type);
  const origPath = `users/${uid}/originals/${photoMeta.id}.${ext}`;
  const thumbPath = `users/${uid}/thumbs/${photoMeta.id}.webp`;

  const origRef = ref(storage, origPath);
  const thumbRef = ref(storage, thumbPath);

  const uploadTasks = [
    uploadBytes(origRef, originalBlob, {
      contentType: photoMeta.type || originalBlob.type || 'image/jpeg',
      cacheControl: 'public,max-age=31536000,immutable'
    })
  ];
  if (thumbBlob) {
    uploadTasks.push(
      uploadBytes(thumbRef, thumbBlob, {
        contentType: 'image/webp',
        cacheControl: 'public,max-age=31536000,immutable'
      })
    );
  }
  await Promise.all(uploadTasks);

  const [origUrl, thumbUrl] = await Promise.all([
    getDownloadURL(origRef),
    thumbBlob ? getDownloadURL(thumbRef) : Promise.resolve('')
  ]);

  const record = {
    ...photoMeta,
    origPath,
    origUrl,
    thumbPath: thumbBlob ? thumbPath : '',
    thumbUrl: thumbUrl || origUrl
  };

  await setDoc(doc(firestore, 'users', uid, 'photos', record.id), record);

  // Store compact AI-ready thumbnail in Firestore so cross-device Gemini AI works without bucket CORS setup
  if (aiThumbDataUrl) {
    await setDoc(doc(firestore, 'users', uid, 'aiThumbs', record.id), {
      dataUrl: aiThumbDataUrl,
      updatedAt: Date.now()
    }).catch(() => {});
  }

  return record;
}

export async function updateFirebasePhoto(photo) {
  const uid = requireUid();
  await setDoc(doc(firestore, 'users', uid, 'photos', photo.id), photo, { merge: true });
}

export async function batchUpdateFirebasePhotos(updates) {
  const uid = requireUid();
  // Firestore writeBatch supports up to 500 writes per batch
  const CHUNK = 400;
  for (let i = 0; i < updates.length; i += CHUNK) {
    const slice = updates.slice(i, i + CHUNK);
    const batch = writeBatch(firestore);
    for (const photo of slice) {
      batch.set(doc(firestore, 'users', uid, 'photos', photo.id), photo, { merge: true });
    }
    await batch.commit();
  }
}

export async function deleteFirebasePhoto(photo) {
  const uid = requireUid();
  await Promise.all([
    deleteDoc(doc(firestore, 'users', uid, 'photos', photo.id)),
    deleteDoc(doc(firestore, 'users', uid, 'aiThumbs', photo.id)).catch(() => {}),
    photo.origPath ? deleteObject(ref(storage, photo.origPath)).catch(() => {}) : Promise.resolve(),
    photo.thumbPath ? deleteObject(ref(storage, photo.thumbPath)).catch(() => {}) : Promise.resolve()
  ]);
}

export async function getFirebaseAiThumbBlob(photoId) {
  const uid = requireUid();
  const snap = await getDoc(doc(firestore, 'users', uid, 'aiThumbs', photoId));
  if (!snap.exists()) return null;
  const dataUrl = snap.data()?.dataUrl;
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const res = await fetch(dataUrl);
  return res.blob();
}

export async function loadFirebaseConfig() {
  const uid = requireUid();
  const snap = await getDoc(doc(firestore, 'users', uid, 'config', 'settings'));
  return snap.exists() ? snap.data() : null;
}

export async function saveFirebaseConfig(config) {
  const uid = requireUid();
  await setDoc(
    doc(firestore, 'users', uid, 'config', 'settings'),
    {
      ...config,
      updatedAt: Date.now()
    },
    { merge: true }
  );
}

export async function loadFirebaseAiUsage(monthKey) {
  const uid = requireUid();
  const snap = await getDoc(doc(firestore, 'users', uid, 'config', `aiUsage-${monthKey}`));
  return snap.exists() ? snap.data() : null;
}

export async function incrementFirebaseAiUsage(monthKey, delta) {
  const uid = requireUid();
  const payload = {
    monthKey,
    requests: increment(Number(delta.requests) || 0),
    promptTokens: increment(Number(delta.promptTokens) || 0),
    cachedTokens: increment(Number(delta.cachedTokens) || 0),
    outputTokens: increment(Number(delta.outputTokens) || 0),
    thoughtsTokens: increment(Number(delta.thoughtsTokens) || 0),
    costUsd: increment(Number(delta.costUsd) || 0),
    updatedAt: Date.now()
  };

  if (delta.models && typeof delta.models === 'object') {
    const modelsMap = {};
    for (const [mk, m] of Object.entries(delta.models)) {
      modelsMap[mk] = {
        modelId: m.modelId || mk,
        requests: increment(Number(m.requests) || 0),
        promptTokens: increment(Number(m.promptTokens) || 0),
        cachedTokens: increment(Number(m.cachedTokens) || 0),
        outputTokens: increment(Number(m.outputTokens) || 0),
        costUsd: increment(Number(m.costUsd) || 0)
      };
    }
    if (Object.keys(modelsMap).length) {
      payload.models = modelsMap;
    }
  }

  await setDoc(doc(firestore, 'users', uid, 'config', `aiUsage-${monthKey}`), payload, { merge: true });
}

export async function saveFirebaseAiUsage(monthKey, usage) {
  const uid = requireUid();
  await setDoc(doc(firestore, 'users', uid, 'config', `aiUsage-${monthKey}`), {
    ...usage,
    monthKey,
    updatedAt: Date.now()
  });
}
