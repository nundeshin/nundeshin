import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyA7GKDTlr8UIe9f0aV_rXFKy13A5m5WFlQ",
  authDomain: "nundeshin-9205d.firebaseapp.com",
  projectId: "nundeshin-9205d",
  storageBucket: "nundeshin-9205d.firebasestorage.app",
  messagingSenderId: "348901595040",
  appId: "1:348901595040:web:a55822ea91d0b5c50076c5",
  measurementId: "G-07YTPTZSQT"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const storage = getStorage(app);
