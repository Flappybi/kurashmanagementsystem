// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
import { getDatabase } from "firebase/database";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyD7TQzv14n4I-6v29sH5cdk6hC3tfDnmB4",
  authDomain: "kurash-scoreboard.firebaseapp.com",
  databaseURL: "https://kurash-scoreboard-default-rtdb.asia-southeast1.firebasedatabase.app/",
  projectId: "kurash-scoreboard",
  storageBucket: "kurash-scoreboard.firebasestorage.app",
  messagingSenderId: "1044742712582",
  appId: "1:1044742712582:web:0ff916133ab4b19b288287",
  measurementId: "G-WQ27G8KTZK"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
export const db = getDatabase(app);