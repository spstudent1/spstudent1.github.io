# Chromebook Companion — https://spstudent1.github.io

Live site: https://spstudent1.github.io/

Extract the ZIP and serve `index.html`, `styles.css`, `app.js`, `project.aia` and `preview.json` together on an HTTPS static host. A subdirectory works. For local use on the Chromebook itself, run `python3 -m http.server 8000 --bind 127.0.0.1` in this folder and visit http://localhost:8000 in Chrome.

Install MIT AI2 Companion, choose **Connect → Chromebook**, and allow the app to open. Keep the tab open. After initialization, look for the project's “moot up” dialog, dismiss it and try the navigation buttons. Disconnect from the page when done. Close Companion fully before retrying a failed session.

## What runs

The [MIT editor](https://github.com/mit-cml/appinventor-sources/blob/master/appinventor/blocklyeditor/src/replmgr.js) and [Android Companion](https://github.com/mit-cml/appinventor-sources/blob/master/appinventor/components/src/com/google/appinventor/components/runtime/ReplForm.java) implement the protocol this page follows. Each click starts a fresh session. Companion registers device and connection information with MIT. The page uses MIT signaling and WebRTC, waits for the empty extension list to load, then sends the generated screen, runtime initialization, five events and component initialization. Each step waits for a return message. No editor login or application server is required. MIT signaling must be reachable. If no ICE servers are advertised, this client uses direct candidates only.

## Updating this project

Replace `project.aia` and run `python3 prepare.py` locally. Publish both `project.aia` and `preview.json` together. The page checks their SHA-256 match before enabling connection. The Python script is only needed to rebuild.

The compiler targets this single Screen1 export and its specific components, properties and block shapes. It does not implement general Blockly compilation, assets, extensions, multiple screens or messages over 15,000 characters. Review any changed blocks before publishing. Hosting makes the source archive, including its author namespace, accessible to site visitors. The exported WebViewer has IgnoreSslErrors, UsesCamera, UsesLocation and UsesMicrophone enabled.

The payload was generated locally. A live ChromeOS session has not been verified.

## Deployment

This site is built and deployed to GitHub Pages by the workflow in `.github/workflows/deploy.yml` on every push to `main`.
