@echo off
title TIME Tracker Server
cd /d "c:\Circular tracker"
start "" "http://localhost:5174/"
npx vite --host 0.0.0.0 --port 5174
